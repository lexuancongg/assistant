package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.dashboard.DashboardStatsResponse;
import com.xuancong.student_management.dto.dashboard.DashboardStatsResponse.*;
import com.xuancong.student_management.entity.*;
import com.xuancong.student_management.entity.enums.ActivityType;
import com.xuancong.student_management.entity.enums.ChatRole;
import com.xuancong.student_management.entity.enums.FileVisibility;
import com.xuancong.student_management.entity.enums.PermissionLevel;
import com.xuancong.student_management.entity.enums.UserRole;
import com.xuancong.student_management.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private static final Long DEFAULT_COMPANY_ID = 1L;
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM");

    private final FileItemRepository fileItemRepository;
    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final FolderRepository folderRepository;
    private final DepartmentRepository departmentRepository;
    private final ActivityLogRepository activityLogRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final ChatCitationRepository chatCitationRepository;
    private final DocumentChunkRepository documentChunkRepository;
    private final FileVersionRepository fileVersionRepository;
    private final FileManagementService fileManagementService;
    private final FolderService folderService;

    @Transactional
    public DashboardStatsResponse getStats() {
        Long companyId = resolveCurrentCompanyId();
        User currentUser = resolveCurrentUser();
        boolean isAdmin = currentUser == null || currentUser.getRole() == UserRole.ADMIN;

        // 1. Active Files (RBAC-aware để KPI và biểu đồ tròn luôn khớp 100%)
        List<FileItem> activeFiles = fileItemRepository.findByCompanyIdAndDeletedAtIsNull(companyId);
        List<FileItem> accessibleFiles = isAdmin
                ? activeFiles
                : activeFiles.stream()
                        .filter(f -> fileManagementService.hasFileAccess(f, currentUser, PermissionLevel.VIEWER))
                        .toList();

        long totalFiles = accessibleFiles.size();
        long totalBytes = accessibleFiles.stream()
                .mapToLong(f -> f.getSizeBytes() != null ? f.getSizeBytes() : 0L)
                .sum();
        long aiIndexed = accessibleFiles.stream()
                .filter(FileItem::isAiIndexed)
                .count();
        long totalUsers = userRepository.count();
        List<Folder> allFolders = folderRepository.findAll();
        long totalFolders = isAdmin
                ? allFolders.size()
                : folderService.getVisibleFolderIds(currentUser, allFolders).size();
        long totalDepartments = departmentRepository.count();

        Company company = companyRepository.findById(companyId).orElse(null);
        double storageQuotaGb = (company != null && company.getStorageQuotaGb() != null)
                ? company.getStorageQuotaGb().doubleValue()
                : 50.0;
        double usedStorageGb = Math.round((totalBytes / (1024.0 * 1024.0 * 1024.0)) * 100.0) / 100.0;

        // AI Queries
        long totalAiQueries = chatMessageRepository.countByRole(ChatRole.USER);
        Instant startOfToday = LocalDate.now(VN_ZONE).atStartOfDay(VN_ZONE).toInstant();
        Instant startOfYesterday = LocalDate.now(VN_ZONE).minusDays(1).atStartOfDay(VN_ZONE).toInstant();
        long aiQueriesToday = chatMessageRepository.countByRoleAndCreatedAtAfter(ChatRole.USER, startOfToday);
        long queriesYesterday = chatMessageRepository.countByRoleAndCreatedAtBetween(ChatRole.USER, startOfYesterday, startOfToday);

        // Growth percent vs yesterday (null if no data yesterday)
        Double queriesGrowthPercent = null;
        if (queriesYesterday > 0) {
            queriesGrowthPercent = Math.round(((aiQueriesToday - queriesYesterday) * 100.0 / queriesYesterday) * 10.0) / 10.0;
        }

        // RAG Accuracy: ưu tiên groundednessScore thật từ FactCheckerAgent (kẹp an toàn 0..100%)
        List<ChatMessageCitation> citations = chatCitationRepository.findAll();
        Double avgGroundedness = chatMessageRepository.findAverageGroundednessScore();
        Double ragAccuracy = null;
        if (avgGroundedness != null) {
            double clamped = Math.max(0.0, Math.min(1.0, avgGroundedness));
            ragAccuracy = Math.round(clamped * 1000.0) / 10.0;
        } else {
            OptionalDouble avgScoreOpt = citations.stream()
                    .filter(c -> c.getScore() != null)
                    .mapToDouble(c -> Math.max(0.0, Math.min(1.0, c.getScore())))
                    .average();
            if (avgScoreOpt.isPresent()) {
                ragAccuracy = Math.round(avgScoreOpt.getAsDouble() * 1000.0) / 10.0;
            }
        }

        // Citations per file
        Map<Long, Long> citationCountByFile = citations.stream()
                .filter(c -> c.getFile() != null)
                .collect(Collectors.groupingBy(c -> c.getFile().getId(), Collectors.counting()));
        Map<Long, Double> citationScoreByFile = citations.stream()
                .filter(c -> c.getFile() != null && c.getScore() != null)
                .collect(Collectors.groupingBy(
                        c -> c.getFile().getId(),
                        Collectors.averagingDouble(c -> Math.max(0.0, Math.min(1.0, c.getScore())))
                ));

        // Average Latency from real chat messages in DB (null nếu chưa có chat)
        Double avgLatency = chatMessageRepository.findAverageLatency();
        Integer averageLatencyMs = (avgLatency != null && avgLatency > 0)
                ? (int) Math.round(avgLatency)
                : null;

        // Real Qdrant Cluster Status
        String qdrantStatus = checkQdrantHealth();

        // Extended AI Metrics
        Double userSatisfactionRate = null;
        long totalChunksIndexed = documentChunkRepository.count();
        long monthlyTokensUsed = 0L;

        // 2. Format Breakdown (từ chính accessibleFiles)
        List<FormatStatDto> formatStats = calculateFormatStats(accessibleFiles, accessibleFiles.size());

        // 3. Top Queried Documents (Real documents from DB, RBAC filtered)
        List<TopDocDto> topDocuments = buildTopDocuments(accessibleFiles, citationCountByFile, citationScoreByFile);

        // 4. Recent Activities (Real audit logs from DB, RBAC filtered)
        List<ActivityFeedDto> recentActivities = buildRecentActivities(currentUser);

        // 5. Daily Query & Latency Trend (Real daily distribution from DB)
        List<DailyQueryStatDto> dailyStats = buildDailyStats();

        return new DashboardStatsResponse(
                totalFiles,
                aiIndexed,
                formatBytes(totalBytes),
                usedStorageGb,
                storageQuotaGb,
                totalFolders,
                totalDepartments,
                totalUsers,
                aiQueriesToday,
                queriesYesterday,
                queriesGrowthPercent,
                totalAiQueries,
                ragAccuracy,
                averageLatencyMs,
                qdrantStatus,
                userSatisfactionRate,
                totalChunksIndexed,
                monthlyTokensUsed,
                formatStats,
                topDocuments,
                recentActivities,
                dailyStats
        );
    }

    private User resolveCurrentUser() {
        try {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken)) {
                return userRepository.findByEmail(auth.getName()).orElse(null);
            }
        } catch (Exception ignored) {}
        return null;
    }

    private Long resolveCurrentCompanyId() {
        User user = resolveCurrentUser();
        if (user != null && user.getCompany() != null) {
            return user.getCompany().getId();
        }
        return DEFAULT_COMPANY_ID;
    }

    private List<FormatStatDto> calculateFormatStats(List<FileItem> files, long totalFiles) {
        if (files.isEmpty() || totalFiles == 0) {
            return List.of(
                    new FormatStatDto("pdf", "PDF Docs", 0, 0.0, "#1D4ED8"),
                    new FormatStatDto("docx", "MS Word", 0, 0.0, "#4F46E5"),
                    new FormatStatDto("xlsx", "Bảng Excel", 0, 0.0, "#7C3AED"),
                    new FormatStatDto("other", "Slide & Khác", 0, 0.0, "#A855F7")
            );
        }

        long pdfCount = 0;
        long docxCount = 0;
        long xlsxCount = 0;
        long otherCount = 0;

        for (FileItem f : files) {
            String ext = f.getFileType();
            if (ext == null || ext.isBlank()) {
                int dotIdx = f.getName() != null ? f.getName().lastIndexOf('.') : -1;
                ext = dotIdx > 0 ? f.getName().substring(dotIdx + 1) : "";
            }
            ext = ext.toLowerCase().trim();

            if (ext.contains("pdf")) {
                pdfCount++;
            } else if (ext.contains("doc")) {
                docxCount++;
            } else if (ext.contains("xls") || ext.contains("csv")) {
                xlsxCount++;
            } else {
                otherCount++;
            }
        }

        double pdfPct = Math.round((pdfCount * 1000.0) / totalFiles) / 10.0;
        double docxPct = Math.round((docxCount * 1000.0) / totalFiles) / 10.0;
        double xlsxPct = Math.round((xlsxCount * 1000.0) / totalFiles) / 10.0;
        double otherPct = Math.max(0.0, Math.round((100.0 - pdfPct - docxPct - xlsxPct) * 10.0) / 10.0);

        List<FormatStatDto> list = new ArrayList<>();
        list.add(new FormatStatDto("pdf", "PDF Docs", pdfCount, pdfPct, "#1D4ED8"));
        list.add(new FormatStatDto("docx", "MS Word", docxCount, docxPct, "#4F46E5"));
        list.add(new FormatStatDto("xlsx", "Bảng Excel", xlsxCount, xlsxPct, "#7C3AED"));
        if (otherCount > 0 || otherPct > 0) {
            list.add(new FormatStatDto("other", "Slide & Khác", otherCount, otherPct, "#A855F7"));
        }
        return list;
    }

    private List<TopDocDto> buildTopDocuments(
            List<FileItem> files,
            Map<Long, Long> citationCountByFile,
            Map<Long, Double> citationScoreByFile
    ) {
        // Sort files: prioritized by citation count, then size, then updated date
        return files.stream()
                .sorted((a, b) -> {
                    long citeA = citationCountByFile.getOrDefault(a.getId(), 0L);
                    long citeB = citationCountByFile.getOrDefault(b.getId(), 0L);
                    if (citeA != citeB) return Long.compare(citeB, citeA);
                    long sizeA = a.getSizeBytes() != null ? a.getSizeBytes() : 0L;
                    long sizeB = b.getSizeBytes() != null ? b.getSizeBytes() : 0L;
                    return Long.compare(sizeB, sizeA);
                })
                .limit(6)
                .map(f -> {
                    String ext = f.getFileType();
                    if (ext == null || ext.isBlank()) {
                        int dotIdx = f.getName() != null ? f.getName().lastIndexOf('.') : -1;
                        ext = dotIdx > 0 ? f.getName().substring(dotIdx + 1) : "file";
                    }
                    ext = ext.toLowerCase().trim();
                    if (ext.equals("doc")) ext = "docx";
                    else if (ext.equals("xls")) ext = "xlsx";
                    else if (ext.equals("markdown")) ext = "md";

                    long citeCount = citationCountByFile.getOrDefault(f.getId(), 0L);
                    double score = Math.max(0.0, Math.min(1.0, citationScoreByFile.getOrDefault(f.getId(), 0.0)));
                    String helpfulness = score > 0
                            ? String.format("%.1f%%", score * 100.0)
                            : "N/A";

                    // Real RAG citation count: number of times this file was cited in AI responses
                    long ragQueries = citeCount;

                    long sizeBytes = f.getSizeBytes() != null ? f.getSizeBytes() : 0L;
                    int chunks = Math.max(1, (int) Math.ceil(sizeBytes / 4096.0));

                    String deptName = (f.getOwnerDepartment() != null)
                            ? f.getOwnerDepartment().getName()
                            : "Kho tri thức chung";

                    RbacInfo rbac = mapRbacInfo(f.getVisibility());
                    int versionNo = fileVersionRepository.findTopByFile_IdOrderByVersionNoDesc(f.getId())
                            .map(FileVersion::getVersionNo)
                            .orElse(1);
                    String version = "v" + Math.max(1, versionNo) + ".0";

                    return new TopDocDto(
                            f.getId(),
                            f.getName(),
                            ext,
                            version,
                            formatBytes(sizeBytes),
                            chunks,
                            deptName,
                            rbac,
                            ragQueries,
                            helpfulness
                    );
                })
                .toList();
    }

    private RbacInfo mapRbacInfo(FileVisibility visibility) {
        if (visibility == null) return new RbacInfo("Toàn công ty", "public");
        return switch (visibility) {
            case COMPANY -> new RbacInfo("Toàn công ty", "public");
            case RESTRICTED -> new RbacInfo("Hạn chế", "restricted");
            case PRIVATE -> new RbacInfo("Riêng tư", "confidential");
            case INHERIT -> new RbacInfo("Hạn chế", "restricted");
        };
    }

    private List<ActivityFeedDto> buildRecentActivities(User currentUser) {
        boolean isAdmin = currentUser == null || currentUser.getRole() == UserRole.ADMIN;
        List<ActivityLog> logs = activityLogRepository.findAllByOrderByCreatedAtDesc();
        return logs.stream()
                .filter(l -> isAdmin
                        || l.getTargetFile() == null
                        || fileManagementService.hasFileAccess(l.getTargetFile(), currentUser, PermissionLevel.VIEWER))
                .limit(6)
                .map(l -> {
                    String actor = (l.getActor() != null && l.getActor().getName() != null)
                            ? l.getActor().getName()
                            : "Hệ thống AI";

                    String target = "";
                    if (l.getTargetFile() != null && l.getTargetFile().getName() != null) {
                        target = l.getTargetFile().getName();
                    } else if (l.getMetadata() != null && l.getMetadata().containsKey("fileName")) {
                        target = String.valueOf(l.getMetadata().get("fileName"));
                    } else {
                        target = "tài liệu hệ thống";
                    }

                    boolean isWarning = l.getActionType() == ActivityType.AI_QUERY_BLOCKED;
                    String iconType = switch (l.getActionType()) {
                        case UPLOAD, DOWNLOAD, DELETE, UPDATE -> "file";
                        case SHARE, PERMISSION_CHANGE -> "access";
                        case AI_QUERY_BLOCKED -> "alert";
                        default -> "ai";
                    };

                    boolean isExtractAction = l.getActionType() == ActivityType.UPDATE
                            && l.getMetadata() != null
                            && "EXTRACT_METADATA".equalsIgnoreCase(String.valueOf(l.getMetadata().get("action")));

                    String action = switch (l.getActionType()) {
                        case UPLOAD -> "vừa nạp";
                        case SHARE -> "vừa chia sẻ";
                        case DOWNLOAD -> "vừa tải xuống";
                        case DELETE -> "đã xóa";
                        case UPDATE -> isExtractAction ? "vừa bóc tách" : "vừa cập nhật";
                        case PERMISSION_CHANGE -> "thay đổi quyền";
                        case AI_QUERY_BLOCKED -> "Cảnh báo RBAC: Chặn truy vấn LLM do không đủ quyền";
                    };

                    String deptName = (l.getActor() != null && l.getActor().getDepartment() != null)
                            ? l.getActor().getDepartment().getName()
                            : (l.getActor() != null && l.getActor().getRole() == UserRole.ADMIN ? "Quản trị" : "Hệ thống");

                    String timeMeta = deptName + " • " + formatRelativeTime(l.getCreatedAt());

                    return new ActivityFeedDto(
                            l.getId(),
                            iconType,
                            actor,
                            action,
                            target,
                            timeMeta,
                            isWarning
                    );
                })
                .toList();
    }

    private String formatRelativeTime(Instant instant) {
        if (instant == null) return "Vừa xong";
        Duration diff = Duration.between(instant, Instant.now());
        long seconds = Math.abs(diff.getSeconds());
        if (seconds < 60) return "Vừa xong";
        if (seconds < 3600) return (seconds / 60) + " phút trước";
        if (seconds < 86400) return (seconds / 3600) + " giờ trước";
        long days = seconds / 86400;
        if (days < 30) return days + " ngày trước";
        return DATE_FMT.withZone(VN_ZONE).format(instant);
    }

    @org.springframework.beans.factory.annotation.Value("${qdrant.url:http://localhost:6333}")
    private String qdrantUrl;

    private List<DailyQueryStatDto> buildDailyStats() {
        LocalDate today = LocalDate.now(VN_ZONE);
        List<DailyQueryStatDto> list = new ArrayList<>();

        Instant thirtyDaysAgo = today.minusDays(30).atStartOfDay(VN_ZONE).toInstant();
        List<ChatMessage> recentMessages = chatMessageRepository.findByCreatedAtAfterOrderByCreatedAtAsc(thirtyDaysAgo);

        Map<LocalDate, List<ChatMessage>> messagesByDate = recentMessages.stream()
                .collect(Collectors.groupingBy(m -> m.getCreatedAt().atZone(VN_ZONE).toLocalDate()));

        DateTimeFormatter shortFmt = DateTimeFormatter.ofPattern("d/M");

        for (int i = 29; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            String dateLabel = (i == 0) ? "Hôm nay" : d.format(shortFmt);

            List<ChatMessage> dayMsgs = messagesByDate.getOrDefault(d, List.of());
            long queries = dayMsgs.stream().filter(m -> m.getRole() == ChatRole.USER).count();
            double avgLatency = dayMsgs.stream()
                    .filter(m -> m.getRole() == ChatRole.ASSISTANT && m.getLatencyMs() != null)
                    .mapToInt(ChatMessage::getLatencyMs)
                    .average()
                    .orElse(0.0);

            int finalQueries = (int) queries;
            int finalLatency = avgLatency > 0 ? (int) Math.round(avgLatency) : 0;

            list.add(new DailyQueryStatDto(dateLabel, finalQueries, finalLatency));
        }

        return list;
    }

    private String checkQdrantHealth() {
        try {
            String baseUrl = (qdrantUrl != null && !qdrantUrl.isBlank()) ? qdrantUrl.trim() : "http://localhost:6333";
            if (!baseUrl.endsWith("/")) baseUrl = baseUrl + "/";
            java.net.http.HttpClient client = java.net.http.HttpClient.newBuilder()
                    .connectTimeout(java.time.Duration.ofMillis(800))
                    .build();
            java.net.http.HttpRequest request = java.net.http.HttpRequest.newBuilder()
                    .uri(java.net.URI.create(baseUrl))
                    .timeout(java.time.Duration.ofMillis(1200))
                    .GET()
                    .build();
            java.net.http.HttpResponse<String> response = client.send(request, java.net.http.HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                String body = response.body();
                int idx = body.indexOf("\"version\":\"");
                if (idx != -1) {
                    int end = body.indexOf("\"", idx + 11);
                    if (end != -1) {
                        return "Operational (v" + body.substring(idx + 11, end) + ")";
                    }
                }
                return "Operational";
            }
            return "Lỗi HTTP " + response.statusCode();
        } catch (java.net.ConnectException e) {
            return "Offline — không kết nối được";
        } catch (java.net.http.HttpTimeoutException e) {
            return "Timeout — không phản hồi";
        } catch (Exception e) {
            return "Không xác định";
        }
    }

    private String formatBytes(long bytes) {
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024L * 1024) return String.format("%.0f KB", bytes / 1024.0);
        if (bytes < 1024L * 1024 * 1024) return String.format("%.1f MB", bytes / (1024.0 * 1024));
        return String.format("%.2f GB", bytes / (1024.0 * 1024 * 1024));
    }
}


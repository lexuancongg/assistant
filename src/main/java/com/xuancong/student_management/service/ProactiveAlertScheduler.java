package com.xuancong.student_management.service;

import com.xuancong.student_management.dto.exploitation.ExploitationDtos.DlpScanItem;
import com.xuancong.student_management.dto.exploitation.ExploitationDtos.ExpiringDocumentItem;
import com.xuancong.student_management.dto.exploitation.ExploitationDtos.KnowledgeAnalyticsResponse;
import com.xuancong.student_management.dto.notification.NotificationMessage;
import com.xuancong.student_management.entity.User;
import com.xuancong.student_management.entity.enums.UserRole;
import com.xuancong.student_management.entity.enums.UserStatus;
import com.xuancong.student_management.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Tác vụ nền cảnh báo chủ động (Proactive Alerts):
 * - Tự động quét hợp đồng sắp hết hạn (<= 30 ngày / đã quá hạn)
 * - Tự động quét tệp DLP rủi ro cao hoặc đang chia sẻ công khai
 * - Gửi thông báo thời gian thực (WebSocket) tới Quản trị viên & Trưởng phòng ban
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProactiveAlertScheduler {

    private final DataExploitationService exploitationService;
    private final NotificationWebSocketService notificationWebSocketService;
    private final UserRepository userRepository;

    // Chống gửi trùng trong cùng ngày cho scheduled job: key = yyyy-MM-dd:type:fileId:userId
    private final Set<String> sentTodayKeys = ConcurrentHashMap.newKeySet();
    private volatile LocalDate lastResetDate = LocalDate.now();

    @Scheduled(cron = "0 0 8 * * *", zone = "Asia/Ho_Chi_Minh")
    public void scheduledDailyProactiveScan() {
        resetIfNewDay();
        List<User> admins = userRepository.findAll().stream()
                .filter(u -> u.getStatus() == UserStatus.ACTIVE && u.getRole() == UserRole.ADMIN)
                .toList();
        for (User admin : admins) {
            try {
                runProactiveCheck(admin, false);
            } catch (Exception e) {
                log.warn("Scheduled proactive scan failed for admin {}: {}", admin.getEmail(), e.getMessage());
            }
        }
    }

    public Map<String, Object> runProactiveCheck(User actor, boolean forceSend) {
        resetIfNewDay();
        Long companyId = actor.getCompany() != null ? actor.getCompany().getId() : null;
        List<User> recipients = userRepository.findAll().stream()
                .filter(u -> u.getStatus() == UserStatus.ACTIVE)
                .filter(u -> u.getRole() == UserRole.ADMIN || u.getRole() == UserRole.MANAGER)
                .filter(u -> companyId == null || (u.getCompany() != null && companyId.equals(u.getCompany().getId())))
                .toList();

        int contractAlerts = 0;
        int dlpAlerts = 0;
        String today = LocalDate.now().toString();

        try {
            KnowledgeAnalyticsResponse analytics = exploitationService.getKnowledgeAnalytics(actor);
            if (analytics != null && analytics.expiringDocuments() != null) {
                for (ExpiringDocumentItem c : analytics.expiringDocuments()) {
                    if (c.daysRemaining() <= 30) {
                        String urgency = c.daysRemaining() < 0
                                ? "đã quá hạn " + Math.abs(c.daysRemaining()) + " ngày"
                                : "chỉ còn " + c.daysRemaining() + " ngày hết hạn";
                        NotificationMessage msg = NotificationMessage.builder()
                                .id(System.currentTimeMillis() + c.fileId())
                                .title("Cảnh báo hợp đồng sắp hết hạn")
                                .message("Hợp đồng \"" + c.fileName() + "\" " + urgency + " (Hạn: " + c.endDate() + ").")
                                .type("CONTRACT_EXPIRY_ALERT")
                                .fileId(c.fileId())
                                .fileName(c.fileName())
                                .timestamp(Instant.now().toString())
                                .build();
                        for (User r : recipients) {
                            String dedupKey = today + ":CONTRACT:" + c.fileId() + ":" + r.getId();
                            if (forceSend || sentTodayKeys.add(dedupKey)) {
                                notificationWebSocketService.sendToUser(r.getId(), msg);
                                contractAlerts++;
                            }
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Proactive contract expiry check failed: {}", e.getMessage());
        }

        try {
            List<DlpScanItem> dlpItems = exploitationService.scanDlp(actor, null);
            for (DlpScanItem item : dlpItems) {
                if (item.publicExposureRisk() || "HIGH".equalsIgnoreCase(item.riskLevel())) {
                    String riskDesc = item.publicExposureRisk()
                            ? "đang chia sẻ công khai kèm dữ liệu nhạy cảm"
                            : "chứa dữ liệu nhạy cảm mức độ CAO";
                    NotificationMessage msg = NotificationMessage.builder()
                            .id(System.currentTimeMillis() + item.fileId() + 1000)
                            .title("Cảnh báo rò rỉ dữ liệu (DLP)")
                            .message("Tệp \"" + item.fileName() + "\" " + riskDesc + ". Vui lòng kiểm tra phân quyền ngay.")
                            .type("DLP_RISK_ALERT")
                            .fileId(item.fileId())
                            .fileName(item.fileName())
                            .timestamp(Instant.now().toString())
                            .build();
                    for (User r : recipients) {
                        String dedupKey = today + ":DLP:" + item.fileId() + ":" + r.getId();
                        if (forceSend || sentTodayKeys.add(dedupKey)) {
                            notificationWebSocketService.sendToUser(r.getId(), msg);
                            dlpAlerts++;
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.warn("Proactive DLP check failed: {}", e.getMessage());
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("contractAlertsSent", contractAlerts);
        summary.put("dlpAlertsSent", dlpAlerts);
        summary.put("recipientsCount", recipients.size());
        summary.put("checkedAt", Instant.now().toString());
        return summary;
    }

    private void resetIfNewDay() {
        LocalDate now = LocalDate.now();
        if (!now.equals(lastResetDate)) {
            sentTodayKeys.clear();
            lastResetDate = now;
        }
    }
}

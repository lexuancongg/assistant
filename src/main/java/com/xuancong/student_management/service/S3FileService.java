package com.xuancong.student_management.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class S3FileService {

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;

    @Value("${aws.s3.bucket}")
    private String bucketName;

    private final Region region = Region.AP_SOUTHEAST_1;
    private final Path localStorageRoot = Paths.get("storage").toAbsolutePath().normalize();

    private String saveLocally(String relativeKey, byte[] bytes) throws IOException {
        Path target = localStorageRoot.resolve(relativeKey).toAbsolutePath().normalize();
        if (!target.startsWith(localStorageRoot)) {
            throw new IOException("Invalid local storage path");
        }
        Files.createDirectories(target.getParent());
        Files.write(target, bytes);
        return target.toString();
    }

    private Path resolveLocalPath(String keyOrUrl) {
        if (keyOrUrl == null || keyOrUrl.isBlank()) return null;
        try {
            Path p = Paths.get(keyOrUrl).toAbsolutePath().normalize();
            if (p.startsWith(localStorageRoot) && Files.exists(p) && Files.isRegularFile(p)) {
                return p;
            }
        } catch (Exception ignored) {}
        return null;
    }

    public String uploadFile(MultipartFile file) throws IOException {

        String originalFilename = file.getOriginalFilename();

        String extension = "";

        if (originalFilename != null && originalFilename.contains(".")) {
            extension = originalFilename.substring(
                    originalFilename.lastIndexOf(".") + 1);
        }

        String key = "docs/"
                + UUID.randomUUID()
                + (extension.isEmpty() ? "" : "." + extension);

        byte[] bytes = file.getBytes();
        try {
            PutObjectRequest request = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(key)
                    .contentType(file.getContentType())
                    .build();

            s3Client.putObject(request, RequestBody.fromBytes(bytes));

            return s3Client.utilities()
                    .getUrl(builder ->
                            builder.bucket(bucketName)
                                    .key(key))
                    .toExternalForm();
        } catch (Exception s3Ex) {
            log.warn("S3 upload failed ({}), falling back to local storage for {}", s3Ex.getMessage(), key);
            return saveLocally(key, bytes);
        }
    }

    public String uploadThumbnail(MultipartFile file) throws IOException {
        String key = "thumbnails/" + UUID.randomUUID() + ".jpg";
        byte[] bytes = file.getBytes();
        try {
            PutObjectRequest request = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(key)
                    .contentType("image/jpeg")
                    .build();

            s3Client.putObject(request, RequestBody.fromBytes(bytes));
            return key;
        } catch (Exception s3Ex) {
            log.warn("S3 thumbnail upload failed ({}), falling back to local storage", s3Ex.getMessage());
            return saveLocally(key, bytes);
        }
    }

    public String uploadThumbnailBytes(byte[] bytes) {
        String key = "thumbnails/" + UUID.randomUUID() + ".jpg";
        try {
            PutObjectRequest request = PutObjectRequest.builder()
                    .bucket(bucketName)
                    .key(key)
                    .contentType("image/jpeg")
                    .build();

            s3Client.putObject(request, RequestBody.fromBytes(bytes));
            return key;
        } catch (Exception s3Ex) {
            log.warn("S3 thumbnail bytes upload failed ({}), falling back to local storage", s3Ex.getMessage());
            try {
                return saveLocally(key, bytes);
            } catch (IOException ioEx) {
                throw new RuntimeException("Local thumbnail save failed", ioEx);
            }
        }
    }

    public software.amazon.awssdk.core.ResponseInputStream<software.amazon.awssdk.services.s3.model.GetObjectResponse> downloadFileInputStream(String keyOrUrl) {
        if (keyOrUrl == null || keyOrUrl.isBlank()) {
            throw new IllegalArgumentException("Key or URL cannot be empty");
        }
        String key = keyOrUrl;
        if (keyOrUrl.contains("docs/")) {
            key = keyOrUrl.substring(keyOrUrl.indexOf("docs/"));
        } else if (keyOrUrl.contains("thumbnails/")) {
            key = keyOrUrl.substring(keyOrUrl.indexOf("thumbnails/"));
        }
        var getObjectRequest = software.amazon.awssdk.services.s3.model.GetObjectRequest.builder()
                .bucket(bucketName)
                .key(key)
                .build();
        return s3Client.getObject(getObjectRequest);
    }

    public byte[] downloadFile(String keyOrUrl) {
        if (keyOrUrl == null || keyOrUrl.isBlank()) {
            throw new IllegalArgumentException("Key or URL cannot be empty");
        }
        Path localPath = resolveLocalPath(keyOrUrl);
        if (localPath != null) {
            try {
                return Files.readAllBytes(localPath);
            } catch (IOException e) {
                throw new RuntimeException("Failed to read local file: " + localPath, e);
            }
        }
        String key = keyOrUrl;
        if (keyOrUrl.contains("docs/")) {
            key = keyOrUrl.substring(keyOrUrl.indexOf("docs/"));
        } else if (keyOrUrl.contains("thumbnails/")) {
            key = keyOrUrl.substring(keyOrUrl.indexOf("thumbnails/"));
        }
        var getObjectRequest = software.amazon.awssdk.services.s3.model.GetObjectRequest.builder()
                .bucket(bucketName)
                .key(key)
                .build();
        try {
            return s3Client.getObjectAsBytes(getObjectRequest).asByteArray();
        } catch (Exception s3Ex) {
            if (keyOrUrl.startsWith("http://") || keyOrUrl.startsWith("https://")) {
                try {
                    java.net.http.HttpClient http = java.net.http.HttpClient.newBuilder()
                            .followRedirects(java.net.http.HttpClient.Redirect.NORMAL)
                            .connectTimeout(Duration.ofSeconds(10))
                            .build();
                    java.net.http.HttpRequest req = java.net.http.HttpRequest.newBuilder()
                            .uri(java.net.URI.create(keyOrUrl))
                            .timeout(Duration.ofSeconds(25))
                            .GET()
                            .build();
                    java.net.http.HttpResponse<byte[]> resp = http.send(req, java.net.http.HttpResponse.BodyHandlers.ofByteArray());
                    if (resp.statusCode() >= 200 && resp.statusCode() < 300 && resp.body() != null) {
                        return resp.body();
                    }
                } catch (Exception httpEx) {
                    log.warn("Direct HTTP fallback download failed for {}: {}", keyOrUrl, httpEx.getMessage());
                }
            }
            throw s3Ex;
        }
    }

    public String generatePresignedUrl(String keyOrUrl, Duration expiration) {
        return generatePresignedUrl(keyOrUrl, expiration, null);
    }

    public String generatePresignedUrl(String keyOrUrl, Duration expiration, String responseContentType) {
        return generatePresignedUrl(keyOrUrl, expiration, responseContentType, null);
    }

    public String generatePresignedUrl(String keyOrUrl, Duration expiration, String responseContentType, String responseContentDisposition) {
        if (keyOrUrl == null || keyOrUrl.isBlank() || s3Presigner == null) {
            return null;
        }
        try {
            String key = keyOrUrl;
            if (keyOrUrl.contains("docs/")) {
                key = keyOrUrl.substring(keyOrUrl.indexOf("docs/"));
            } else if (keyOrUrl.contains("thumbnails/")) {
                key = keyOrUrl.substring(keyOrUrl.indexOf("thumbnails/"));
            }
            final String finalKey = key;
            GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                    .signatureDuration(expiration != null ? expiration : Duration.ofMinutes(30))
                    .getObjectRequest(b -> {
                        b.bucket(bucketName).key(finalKey);
                        if (responseContentType != null && !responseContentType.isBlank()) {
                            b.responseContentType(responseContentType);
                        }
                        if (responseContentDisposition != null && !responseContentDisposition.isBlank()) {
                            b.responseContentDisposition(responseContentDisposition);
                        }
                    })
                    .build();
            return s3Presigner.presignGetObject(presignRequest).url().toString();
        } catch (Exception e) {
            log.error("Error generating S3 presigned URL for key/url: {}", keyOrUrl, e);
            return null;
        }
    }

    public void deleteFile(String keyOrUrl) {
        if (keyOrUrl == null || keyOrUrl.isBlank()) {
            return;
        }
        Path localPath = resolveLocalPath(keyOrUrl);
        if (localPath != null) {
            try {
                Files.deleteIfExists(localPath);
            } catch (IOException ignored) {}
            return;
        }
        String key = keyOrUrl;
        if (keyOrUrl.contains("docs/")) {
            key = keyOrUrl.substring(keyOrUrl.indexOf("docs/"));
        } else if (keyOrUrl.contains("thumbnails/")) {
            key = keyOrUrl.substring(keyOrUrl.indexOf("thumbnails/"));
        }
        try {
            DeleteObjectRequest deleteObjectRequest = DeleteObjectRequest.builder()
                    .bucket(bucketName)
                    .key(key)
                    .build();
            s3Client.deleteObject(deleteObjectRequest);
            log.info("Deleted S3 object successfully: key={}", key);
        } catch (Exception e) {
            log.error("Failed to delete S3 object key={}: {}", key, e.getMessage());
        }
    }

    public String copyFile(String sourceKeyOrUrl, String newKey) {
        if (sourceKeyOrUrl == null || sourceKeyOrUrl.isBlank() || newKey == null || newKey.isBlank()) {
            return null;
        }
        Path localSource = resolveLocalPath(sourceKeyOrUrl);
        if (localSource != null) {
            try {
                byte[] bytes = Files.readAllBytes(localSource);
                return saveLocally(newKey, bytes);
            } catch (IOException e) {
                log.error("Failed to copy local file from {} to {}: {}", localSource, newKey, e.getMessage(), e);
                throw new RuntimeException("Lỗi sao chép file cục bộ", e);
            }
        }
        String sourceKey = sourceKeyOrUrl;
        if (sourceKeyOrUrl.contains("docs/")) {
            sourceKey = sourceKeyOrUrl.substring(sourceKeyOrUrl.indexOf("docs/"));
        } else if (sourceKeyOrUrl.contains("thumbnails/")) {
            sourceKey = sourceKeyOrUrl.substring(sourceKeyOrUrl.indexOf("thumbnails/"));
        }
        try {
            software.amazon.awssdk.services.s3.model.CopyObjectRequest copyRequest =
                    software.amazon.awssdk.services.s3.model.CopyObjectRequest.builder()
                            .sourceBucket(bucketName)
                            .sourceKey(sourceKey)
                            .destinationBucket(bucketName)
                            .destinationKey(newKey)
                            .build();
            s3Client.copyObject(copyRequest);
            log.info("Copied S3 object successfully from {} to {}", sourceKey, newKey);
            return s3Client.utilities().getUrl(builder -> builder.bucket(bucketName).key(newKey)).toExternalForm();
        } catch (Exception e) {
            log.error("Failed to copy S3 object from {} to {}: {}", sourceKey, newKey, e.getMessage(), e);
            throw new RuntimeException("Lỗi sao chép file trên storage", e);
        }
    }


    public String uploadBytes(String key, byte[] bytes, String contentType) {
        if (key == null || bytes == null) return null;
        PutObjectRequest request = PutObjectRequest.builder()
                .bucket(bucketName)
                .key(key)
                .contentType(contentType != null ? contentType : "application/octet-stream")
                .build();

        s3Client.putObject(
                request,
                RequestBody.fromBytes(bytes)
        );

        return s3Client.utilities()
                .getUrl(builder -> builder.bucket(bucketName).key(key))
                .toExternalForm();
    }

}

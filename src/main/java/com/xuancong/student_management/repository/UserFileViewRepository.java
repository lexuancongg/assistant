package com.xuancong.student_management.repository;

import com.xuancong.student_management.entity.UserFileView;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserFileViewRepository extends JpaRepository<UserFileView, Long> {

    @Query("SELECT v FROM UserFileView v WHERE v.user.id = :userId ORDER BY v.lastOpenedAt DESC")
    List<UserFileView> findByUserIdOrderByLastOpenedAtDesc(@Param("userId") Long userId);

    Optional<UserFileView> findByUserIdAndFileId(Long userId, Long fileId);

    @Modifying
    @Query("DELETE FROM UserFileView v WHERE v.file.id = :fileId")
    void deleteByFileId(@Param("fileId") Long fileId);

    @Modifying
    @Query("DELETE FROM UserFileView v WHERE v.file.id IN :fileIds")
    void deleteByFileIdIn(@Param("fileIds") List<Long> fileIds);
}

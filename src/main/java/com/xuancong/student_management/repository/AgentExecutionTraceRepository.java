package com.xuancong.student_management.repository;

import com.xuancong.student_management.entity.AgentExecutionTrace;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface AgentExecutionTraceRepository extends JpaRepository<AgentExecutionTrace, Long> {
    List<AgentExecutionTrace> findByMessage_IdOrderByStepOrderAsc(Long messageId);

    List<AgentExecutionTrace> findByMessage_IdInOrderByStepOrderAsc(Collection<Long> messageIds);

    void deleteByMessage_IdIn(Collection<Long> messageIds);
}

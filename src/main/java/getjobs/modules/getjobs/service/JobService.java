package getjobs.modules.getjobs.service;

import getjobs.repository.JobRepository;
import getjobs.repository.JobRepository.LedgerFilter;
import getjobs.repository.entity.JobEntity;
import getjobs.modules.recruitment.domain.RecruitmentSalaryMatch;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;

/** Provides the job-ledger operations consumed by the current workspace. */
@Service
@RequiredArgsConstructor
public class JobService {

    private final JobRepository jobRepository;

    /** Searches the persisted job ledger with filters applied before pagination. */
    @Transactional(readOnly = true)
    public Page<JobEntity> search(LedgerFilter filter, int page, int size, BigDecimal minSalary, BigDecimal maxSalary) {
        if ((minSalary != null && minSalary.signum() < 0) || (maxSalary != null && maxSalary.signum() < 0)
                || (minSalary != null && maxSalary != null && minSalary.compareTo(maxSalary) > 0)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "月薪范围无效");
        }
        Pageable pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "id"));
        if (minSalary == null && maxSalary == null) {
            return jobRepository.search(filter, pageable);
        }
        var ids = new ArrayList<Long>();
        long matched = 0;
        try (var rows = jobRepository.streamLedgerSalaries(filter)) {
            var iterator = rows.iterator();
            while (iterator.hasNext()) {
                var row = iterator.next();
                if (RecruitmentSalaryMatch.overlapsMonthly(row.getSalaryDesc(), minSalary, maxSalary).orElse(false)) {
                    if (matched >= pageable.getOffset() && ids.size() < size) {
                        ids.add(row.getId());
                    }
                    matched++;
                }
            }
        }
        var jobs = jobRepository.findAllById(ids).stream()
                .sorted(Comparator.comparing(JobEntity::getId).reversed()).toList();
        return new PageImpl<>(jobs, pageable, matched);
    }

    /** Updates a manual contact marker without overwriting confirmed success. */
    @Transactional
    public boolean updateContacted(Long id, Boolean contacted) {
        if (id == null || contacted == null) {
            return false;
        }
        return jobRepository.updateManualContactMarker(id, contacted, LocalDateTime.now()) > 0;
    }
}

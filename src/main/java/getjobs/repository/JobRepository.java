package getjobs.repository;

import getjobs.repository.entity.JobEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

/** Persists the workspace job ledger and confirmed contact history. */
public interface JobRepository extends JpaRepository<JobEntity, Long> {

    /** Uncontacted delivery candidates, independent of their discovery date. */
    @Query("SELECT j FROM JobEntity j WHERE j.platform = :platform AND j.isDeleted = false "
            + "AND (j.status IS NULL OR j.status <> 3) "
            + "AND (j.isContacted IS NULL OR j.isContacted = false) ORDER BY j.id ASC")
    List<JobEntity> findDeliveryCandidates(@Param("platform") String platform, Pageable pageable);

    /** Updates one manual marker without overwriting a concurrently confirmed success. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE JobEntity j SET j.isContacted = :contacted, j.updatedAt = :now "
            + "WHERE j.id = :id AND (j.status IS NULL OR j.status <> 3)")
    int updateManualContactMarker(@Param("id") Long id, @Param("contacted") boolean contacted,
            @Param("now") LocalDateTime now);

    /** Returns contacted identities only within the current platform discovery batch. */
    @Query("SELECT DISTINCT j.encryptJobId FROM JobEntity j WHERE j.platform = :platform "
            + "AND j.encryptJobId IN :ids AND (j.status = 3 OR j.isContacted = true)")
    Set<String> findContactedIds(@Param("platform") String platform, @Param("ids") List<String> ids);

    /** Records confirmed success for all duplicates of one platform identity. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE JobEntity j SET j.status = 3, j.isContacted = true, j.updatedAt = :now "
            + "WHERE j.platform = :platform AND j.encryptJobId = :jobId")
    int markContactSucceeded(@Param("platform") String platform, @Param("jobId") String jobId,
            @Param("now") LocalDateTime now);

    String LEDGER_FILTER = """
            FROM JobEntity j
            WHERE (:#{#filter.platform()} IS NULL OR LOWER(j.platform) = LOWER(:#{#filter.platform()}))
            AND (:#{#filter.status()} IS NULL OR j.status = :#{#filter.status()})
            AND (:#{#filter.contactedOnly()} = false OR j.status = 3 OR j.isContacted = true)
            AND (:#{#filter.uncontactedOnly()} = false OR (COALESCE(j.status, 0) <> 3 AND COALESCE(j.isContacted, false) = false))
            AND (:#{#filter.keyword()} IS NULL
                OR LOWER(j.jobTitle) LIKE LOWER(CONCAT('%', :#{#filter.keyword()}, '%'))
                OR LOWER(j.companyName) LIKE LOWER(CONCAT('%', :#{#filter.keyword()}, '%'))
                OR LOWER(j.hrName) LIKE LOWER(CONCAT('%', :#{#filter.keyword()}, '%')))
            AND (:#{#filter.city()} IS NULL
                OR j.workCity LIKE CONCAT('%', :#{#filter.city()}, '%')
                OR j.workArea LIKE CONCAT('%', :#{#filter.city()}, '%'))
            AND (:#{#filter.experience()} IS NULL OR j.jobExperience = :#{#filter.experience()})
            AND (:#{#filter.degree()} IS NULL OR j.jobDegree = :#{#filter.degree()})
            AND (:#{#filter.industry()} IS NULL OR j.companyIndustry LIKE CONCAT('%', :#{#filter.industry()}, '%'))
            """;

    record LedgerFilter(String platform, Integer status, String keyword, boolean contactedOnly,
            boolean uncontactedOnly, String city, String experience, String degree, String industry) { }

    interface LedgerSalary {
        Long getId();
        String getSalaryDesc();
    }

    @Query("SELECT j " + LEDGER_FILTER)
    Page<JobEntity> search(@Param("filter") LedgerFilter filter, Pageable pageable);

    @Query("SELECT j.id AS id, j.salaryDesc AS salaryDesc " + LEDGER_FILTER + " ORDER BY j.id DESC")
    Stream<LedgerSalary> streamLedgerSalaries(@Param("filter") LedgerFilter filter);

    /** Finds the newest persisted snapshot for one platform job identity. */
    List<JobEntity> findAllByPlatformAndEncryptJobIdOrderByCreatedAtDesc(String platform, String encryptJobId);

    /** Finds snapshots for startup deduplication, newest first. */
    List<JobEntity> findAllByEncryptJobIdOrderByCreatedAtDesc(String encryptJobId);

    /** Finds duplicated platform job identifiers left by historical versions. */
    @Query("SELECT j.encryptJobId FROM JobEntity j WHERE j.encryptJobId IS NOT NULL "
            + "GROUP BY j.encryptJobId HAVING COUNT(j.id) > 1")
    List<String> findEncryptJobIdsWithDuplicates();
}

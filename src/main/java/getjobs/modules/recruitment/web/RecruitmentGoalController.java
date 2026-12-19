package getjobs.modules.recruitment.web;

import getjobs.modules.recruitment.application.RecruitmentGoalService;
import getjobs.modules.recruitment.application.RecruitmentGoalView;
import getjobs.modules.recruitment.domain.RecruitmentIntentCard;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * 求职目标与意向卡 HTTP 控制器
 */
@RestController
@RequestMapping("/api/recruitment/goals")
@RequiredArgsConstructor
public class RecruitmentGoalController {

    private final RecruitmentGoalService goalService;

    @PostMapping("/interpret")
    @ResponseStatus(HttpStatus.CREATED)
    public RecruitmentGoalView interpret(@RequestBody InterpretGoalRequest request) {
        return goalService.interpretAndActivateView(request.goal());
    }

    @GetMapping("/active")
    public RecruitmentGoalView active() {
        return goalService.activeView();
    }

    @PostMapping("/confirm")
    @ResponseStatus(HttpStatus.CREATED)
    public RecruitmentGoalView confirm(@RequestBody ConfirmGoalRequest request) {
        return goalService.confirmView(request.sourceId(), request.card());
    }

    public record InterpretGoalRequest(String goal) { }

    public record ConfirmGoalRequest(Long sourceId, RecruitmentIntentCard card) { }
}

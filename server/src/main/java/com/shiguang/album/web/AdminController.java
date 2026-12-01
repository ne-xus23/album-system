package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.BizException;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.domain.User;
import com.shiguang.album.service.AdminService;
import com.shiguang.album.web.dto.Reqs;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService admin;

    public AdminController(AdminService admin) {
        this.admin = admin;
    }

    @GetMapping("/users")
    public ApiResponse<PageResult<User>> users(@RequestParam(required = false) String keyword,
                                               @RequestParam(defaultValue = "1") int page,
                                               @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(admin.page(keyword, page, size));
    }

    @PutMapping("/users/{id}/status")
    public ApiResponse<Void> status(@PathVariable long id, @RequestBody Reqs.StatusBody body,
                                    HttpSession session) {
        if (body == null || body.status() == null || (body.status() != 0 && body.status() != 1)) {
            throw new BizException(400, "状态参数只能是 0 或 1");
        }
        admin.setStatus(SessionUid.of(session), id, body.status());
        return ApiResponse.ok();
    }
}

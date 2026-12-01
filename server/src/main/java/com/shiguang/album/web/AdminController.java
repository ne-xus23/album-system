package com.shiguang.album.web;

import com.shiguang.album.auth.SessionUid;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.common.BizException;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.service.AdminService;
import com.shiguang.album.web.dto.AdminOverview;
import com.shiguang.album.web.dto.AdminUserView;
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
    public ApiResponse<PageResult<AdminUserView>> users(@RequestParam(required = false) String keyword,
                                                        @RequestParam(defaultValue = "1") int page,
                                                        @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(admin.page(keyword, page, size));
    }

    /** 全站数据概览：账号、相册、照片、占用空间、点赞收藏。 */
    @GetMapping("/overview")
    public ApiResponse<AdminOverview> overview() {
        return ApiResponse.ok(admin.overview());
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

    /** 设为 / 取消管理员：role 传 1 是设，0 是取消。基础管理员动不了。 */
    @PutMapping("/users/{id}/role")
    public ApiResponse<Void> role(@PathVariable long id, @RequestBody Reqs.MemberRoleBody body,
                                  HttpSession session) {
        if (body == null || body.role() == null) {
            throw new BizException(400, "缺 role 参数");
        }
        String raw = body.role().trim();
        int role;
        if ("admin".equals(raw) || "1".equals(raw)) {
            role = 1;
        } else if ("user".equals(raw) || "member".equals(raw) || "0".equals(raw)) {
            role = 0;
        } else {
            throw new BizException(400, "role 只认 0 或 1");
        }
        admin.setRole(SessionUid.of(session), id, role);
        return ApiResponse.ok();
    }
}

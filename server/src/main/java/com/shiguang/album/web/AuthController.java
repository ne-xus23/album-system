package com.shiguang.album.web;

import com.shiguang.album.auth.SessionKeys;
import com.shiguang.album.common.ApiResponse;
import com.shiguang.album.domain.User;
import com.shiguang.album.service.AuthService;
import com.shiguang.album.web.dto.Reqs;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService auth;

    public AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/register")
    public ApiResponse<User> register(@RequestBody Reqs.Register req, HttpServletRequest request) {
        User u = auth.register(req.email(), req.nickname(), req.password());
        HttpSession session = request.getSession(true);
        request.changeSessionId();
        bind(session, u);
        return ApiResponse.ok(u);
    }

    @PostMapping("/login")
    public ApiResponse<User> login(@RequestBody Reqs.Login req, HttpServletRequest request) {
        User u = auth.login(req.email(), req.password(), clientIp(request), request.getHeader("User-Agent"));
        HttpSession session = request.getSession(true);
        request.changeSessionId();
        bind(session, u);
        return ApiResponse.ok(u);
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout(HttpSession session) {
        session.invalidate();
        return ApiResponse.ok();
    }

    @GetMapping("/me")
    public ApiResponse<User> me(HttpSession session) {
        return ApiResponse.ok(auth.require(currentUid(session)));
    }

    @PutMapping("/profile")
    public ApiResponse<User> profile(@RequestBody Reqs.Profile req, HttpSession session) {
        User u = auth.updateProfile(currentUid(session), req.nickname(), req.avatarKey());
        session.setAttribute(SessionKeys.NICKNAME, u.nickname());
        return ApiResponse.ok(u);
    }

    @PutMapping("/password")
    public ApiResponse<Void> password(@RequestBody Reqs.Password req, HttpSession session) {
        String newPwdHash = auth.changePassword(currentUid(session), req.oldPassword(), req.newPassword());
        session.setAttribute(SessionKeys.PWD, newPwdHash);
        return ApiResponse.ok();
    }

    @PostMapping("/forgot/code")
    public ApiResponse<Void> forgotCode(@RequestBody Reqs.ForgotCode req) {
        auth.requestResetCode(req == null ? null : req.email());
        return ApiResponse.ok();
    }

    @PostMapping("/forgot")
    public ApiResponse<Void> forgot(@RequestBody Reqs.Forgot req) {
        auth.resetByCode(req.email(), req.code(), req.newPassword());
        return ApiResponse.ok();
    }

    private void bind(HttpSession session, User u) {
        session.setAttribute(SessionKeys.UID, u.id());
        session.setAttribute(SessionKeys.ROLE, u.role());
        session.setAttribute(SessionKeys.NICKNAME, u.nickname());
        session.setAttribute(SessionKeys.PWD, u.pwdHash());
    }

    private long currentUid(HttpSession session) {
        Object v = session.getAttribute(SessionKeys.UID);
        return v instanceof Long id ? id : ((Number) v).longValue();
    }

    private String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}

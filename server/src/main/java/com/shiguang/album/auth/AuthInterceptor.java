package com.shiguang.album.auth;

import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class AuthInterceptor implements HandlerInterceptor {

    private final UserRepository users;

    public AuthInterceptor(UserRepository users) {
        this.users = users;
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
        String path = req.getRequestURI();
        if (!path.startsWith("/api/")) {
            return true;
        }
        // 未登录也能调的几个入口
        if (path.equals("/api/auth/login") || path.equals("/api/auth/register")
                || path.equals("/api/auth/forgot") || path.equals("/api/auth/forgot/code")
                || path.equals("/api/health")) {
            return true;
        }

        HttpSession session = req.getSession(false);
        if (session == null || session.getAttribute(SessionKeys.UID) == null) {
            throw new BizException(401, "请先登录");
        }
        long uid = SessionUid.of(session);
        User user = users.findById(uid).orElse(null);
        if (user == null) {
            session.invalidate();
            throw new BizException(401, "登录状态失效了，重新登一次");
        }
        if (!user.isEnabled()) {
            session.invalidate();
            throw new BizException(401, "账号已被停用，请联系管理员");
        }
        Object sessionPwd = session.getAttribute(SessionKeys.PWD);
        if (!(sessionPwd instanceof String pwd) || !PasswordUtil.constantTimeEquals(pwd, user.pwdHash())) {
            session.invalidate();
            throw new BizException(401, "密码已修改，请重新登录");
        }
        if (path.startsWith("/api/admin/") && !user.isAdmin()) {
            throw new BizException(403, "只有管理员能进这里");
        }
        return true;
    }
}

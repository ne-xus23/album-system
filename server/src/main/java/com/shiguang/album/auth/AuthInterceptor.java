package com.shiguang.album.auth;

import com.shiguang.album.common.BizException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class AuthInterceptor implements HandlerInterceptor {

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
        String path = req.getRequestURI();
        if (!path.startsWith("/api/")) {
            return true;
        }
        // 未登录也能调的几个入口
        if (path.equals("/api/auth/login") || path.equals("/api/auth/register")
                || path.equals("/api/auth/forgot") || path.equals("/api/health")) {
            return true;
        }

        HttpSession session = req.getSession(false);
        if (session == null || session.getAttribute(SessionKeys.UID) == null) {
            throw new BizException(401, "请先登录");
        }
        if (path.startsWith("/api/admin/")) {
            Object role = session.getAttribute(SessionKeys.ROLE);
            if (!(role instanceof Integer r) || r != 1) {
                throw new BizException(403, "只有管理员能进这里");
            }
        }
        return true;
    }
}

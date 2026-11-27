package com.shiguang.album.auth;

import com.shiguang.album.common.BizException;
import jakarta.servlet.http.HttpSession;

public final class SessionUid {

    private SessionUid() {
    }

    public static long of(HttpSession session) {
        Object v = session == null ? null : session.getAttribute(SessionKeys.UID);
        if (v instanceof Number n) {
            return n.longValue();
        }
        throw new BizException(401, "请先登录");
    }

    public static boolean isAdmin(HttpSession session) {
        Object v = session == null ? null : session.getAttribute(SessionKeys.ROLE);
        return v instanceof Number n && n.intValue() == 1;
    }
}

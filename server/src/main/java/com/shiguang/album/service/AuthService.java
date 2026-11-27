package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.auth.PasswordUtil;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.LoginLogRepository;
import com.shiguang.album.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.regex.Pattern;

@Service
public class AuthService {

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final UserRepository users;
    private final LoginLogRepository loginLogs;

    public AuthService(UserRepository users, LoginLogRepository loginLogs) {
        this.users = users;
        this.loginLogs = loginLogs;
    }

    @Transactional
    public User register(String email, String nickname, String rawPassword) {
        String mail = normalizeEmail(email);
        if (!EMAIL.matcher(mail).matches()) {
            throw new BizException("邮箱格式不对");
        }
        String nick = nickname == null ? "" : nickname.trim();
        if (nick.length() < 2 || nick.length() > 20) {
            throw new BizException("昵称写 2 到 20 个字");
        }
        checkPassword(rawPassword);
        if (users.findByEmail(mail).isPresent()) {
            throw new BizException(409, "这个邮箱已经注册过了");
        }
        long id = users.insert(mail, nick, PasswordUtil.hash(mail, rawPassword), 0);
        return users.findById(id).orElseThrow(() -> new BizException(500, "注册失败"));
    }

    public User login(String email, String rawPassword, String ip, String ua) {
        String mail = normalizeEmail(email);
        User user = users.findByEmail(mail)
                .orElseThrow(() -> new BizException(401, "邮箱或密码不对"));
        if (!PasswordUtil.matches(mail, rawPassword, user.pwdHash())) {
            throw new BizException(401, "邮箱或密码不对");
        }
        if (!user.isEnabled()) {
            throw new BizException(403, "账号已被停用，请联系管理员");
        }
        loginLogs.insert(user.id(), ip, ua);
        return user;
    }

    public User require(long id) {
        return users.findById(id).orElseThrow(() -> new BizException(401, "登录状态失效了，重新登一次"));
    }

    @Transactional
    public User updateProfile(long uid, String nickname, String avatarKey) {
        String nick = nickname == null ? "" : nickname.trim();
        if (nick.length() < 2 || nick.length() > 20) {
            throw new BizException("昵称写 2 到 20 个字");
        }
        User old = require(uid);
        users.updateProfile(uid, nick, avatarKey == null ? old.avatarKey() : avatarKey);
        return require(uid);
    }

    @Transactional
    public void changePassword(long uid, String oldRaw, String newRaw) {
        User user = require(uid);
        if (!PasswordUtil.matches(user.email(), oldRaw, user.pwdHash())) {
            throw new BizException("原密码不对");
        }
        checkPassword(newRaw);
        if (oldRaw.equals(newRaw)) {
            throw new BizException("新密码和原密码一样");
        }
        users.updatePassword(uid, PasswordUtil.hash(user.email(), newRaw));
    }

    /** 忘记密码：演示版不做邮件，直接按邮箱重置成一个固定密码，界面上写清楚。 */
    @Transactional
    public void resetByEmail(String email, String newRaw) {
        String mail = normalizeEmail(email);
        User user = users.findByEmail(mail)
                .orElseThrow(() -> new BizException(404, "这个邮箱没注册过"));
        checkPassword(newRaw);
        users.updatePassword(user.id(), PasswordUtil.hash(mail, newRaw));
    }

    private void checkPassword(String raw) {
        if (raw == null || raw.length() < 6 || raw.length() > 32) {
            throw new BizException("密码写 6 到 32 位");
        }
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new BizException("邮箱不能空着");
        }
        return email.trim().toLowerCase();
    }
}

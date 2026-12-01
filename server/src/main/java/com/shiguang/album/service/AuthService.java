package com.shiguang.album.service;

import com.shiguang.album.auth.PasswordUtil;
import com.shiguang.album.auth.ResetCodeStore;
import com.shiguang.album.common.BizException;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.LoginLogRepository;
import com.shiguang.album.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final UserRepository users;
    private final LoginLogRepository loginLogs;
    private final ResetCodeStore resetCodes;

    public AuthService(UserRepository users, LoginLogRepository loginLogs, ResetCodeStore resetCodes) {
        this.users = users;
        this.loginLogs = loginLogs;
        this.resetCodes = resetCodes;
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
    public String changePassword(long uid, String oldRaw, String newRaw) {
        User user = require(uid);
        if (!PasswordUtil.matches(user.email(), oldRaw, user.pwdHash())) {
            throw new BizException("原密码不对");
        }
        checkPassword(newRaw);
        if (oldRaw.equals(newRaw)) {
            throw new BizException("新密码和原密码一样");
        }
        String newHash = PasswordUtil.hash(user.email(), newRaw);
        users.updatePassword(uid, newHash);
        return newHash;
    }

    /** 申请找回密码验证码：不暴露邮箱是否存在、是否停用或是否管理员。 */
    public void requestResetCode(String email) {
        if (email == null || email.isBlank()) {
            return;
        }
        String mail = email.trim().toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(mail).matches()) {
            return;
        }
        users.findByEmail(mail)
                .filter(u -> u.isEnabled() && !u.isAdmin())
                .ifPresent(u -> {
                    String code = resetCodes.issue(mail);
                    log.warn("[模拟邮件] 找回密码邮箱={} 验证码={}（10分钟有效）", mail, code);
                });
    }

    /** 忘记密码：校验 6 位一次性验证码，且不对未知邮箱/停用账号/管理员泄露枚举信息。 */
    @Transactional
    public void resetByCode(String email, String code, String newRaw) {
        checkPassword(newRaw);
        if (email == null || email.isBlank() || code == null || code.isBlank()) {
            throw new BizException(400, "验证码不正确或已过期");
        }
        String mail = email.trim().toLowerCase(Locale.ROOT);
        User user = users.findByEmail(mail).orElse(null);
        if (user == null || !user.isEnabled() || user.isAdmin()) {
            throw new BizException(400, "验证码不正确或已过期");
        }
        if (!resetCodes.verifyAndConsume(mail, code)) {
            throw new BizException(400, "验证码不正确或已过期");
        }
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
        return email.trim().toLowerCase(Locale.ROOT);
    }
}

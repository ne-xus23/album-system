package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.PhotoLikeRepository;
import com.shiguang.album.repository.UserRepository;
import com.shiguang.album.web.dto.AdminOverview;
import com.shiguang.album.web.dto.AdminUserView;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AdminService {

    /**
     * 基础管理员：初始化数据里那个账号，全站只有一个。
     * 他不能被停用、不能被取消管理员，也不能被删——不然一不留神就没人能进后台了。
     */
    public static final String PRIMARY_EMAIL = "admin@shiguang.local";

    private final UserRepository users;
    private final PhotoLikeRepository likes;
    private final JdbcTemplate jdbc;

    public AdminService(UserRepository users, PhotoLikeRepository likes, JdbcTemplate jdbc) {
        this.users = users;
        this.likes = likes;
        this.jdbc = jdbc;
    }

    public PageResult<AdminUserView> page(String keyword, int page, int size) {
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), 50);
        List<User> list = users.search(keyword, (p - 1) * s, s);
        int total = users.countSearch(keyword);
        List<AdminUserView> views = list.stream().map(u -> AdminUserView.of(u, PRIMARY_EMAIL)).toList();
        return PageResult.of(views, total, p, s);
    }

    public AdminOverview overview() {
        return new AdminOverview(
                count("SELECT COUNT(*) FROM t_user"),
                count("SELECT COUNT(*) FROM t_user WHERE role = 1"),
                count("SELECT COUNT(*) FROM t_album WHERE status = 0"),
                count("SELECT COUNT(*) FROM t_photo WHERE status = 0"),
                count("SELECT COUNT(*) FROM t_photo WHERE status = 1"),
                count("SELECT COALESCE(SUM(size_bytes), 0) FROM t_photo WHERE status = 0"),
                likes.countAll("like"),
                likes.countAll("fav"));
    }

    private long count(String sql) {
        Long n = jdbc.queryForObject(sql, Long.class);
        return n == null ? 0 : n;
    }

    public boolean isPrimary(User u) {
        return u.email() != null && u.email().equalsIgnoreCase(PRIMARY_EMAIL);
    }

    @Transactional
    public void setStatus(long operatorId, long targetId, int status) {
        if (operatorId == targetId) {
            throw new BizException("不能停用自己");
        }
        if (status != 0 && status != 1) {
            throw new BizException("状态值不对");
        }
        User target = users.findById(targetId).orElseThrow(() -> new BizException(404, "用户不存在"));
        if (isPrimary(target)) {
            throw new BizException("基础管理员不能被停用");
        }
        if (target.isAdmin()) {
            throw new BizException("管理员账号不能被停用，先取消他的管理员身份");
        }
        users.updateStatus(targetId, status);
    }

    /**
     * 设为 / 取消管理员。
     * 规则：只有管理员能调（拦截器已挡）；基础管理员永远动不了；也不能改自己，
     * 免得把最后一个能进后台的账号也摘了。
     */
    @Transactional
    public void setRole(long operatorId, long targetId, int role) {
        if (role != 0 && role != 1) {
            throw new BizException(400, "角色参数只能是 0 或 1");
        }
        User target = users.findById(targetId).orElseThrow(() -> new BizException(404, "用户不存在"));
        if (isPrimary(target)) {
            throw new BizException("基础管理员只有一人，身份不能改");
        }
        if (targetId == operatorId) {
            throw new BizException("不能改自己的管理员身份，让另一个管理员来操作");
        }
        if (target.status() != 1) {
            throw new BizException("先恢复这个账号，再设管理员");
        }
        users.updateRole(targetId, role);
    }
}

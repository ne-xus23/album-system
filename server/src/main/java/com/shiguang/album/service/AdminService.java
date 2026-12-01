package com.shiguang.album.service;

import com.shiguang.album.common.BizException;
import com.shiguang.album.common.PageResult;
import com.shiguang.album.domain.User;
import com.shiguang.album.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AdminService {

    private final UserRepository users;

    public AdminService(UserRepository users) {
        this.users = users;
    }

    public PageResult<User> page(String keyword, int page, int size) {
        int p = Math.max(1, page);
        int s = Math.min(Math.max(1, size), 50);
        List<User> list = users.search(keyword, (p - 1) * s, s);
        int total = users.countSearch(keyword);
        return PageResult.of(list, total, p, s);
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
        if (target.isAdmin()) {
            throw new BizException("管理员账号不能被停用");
        }
        users.updateStatus(targetId, status);
    }
}

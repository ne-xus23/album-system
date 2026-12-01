package com.shiguang.album.config;

import com.shiguang.album.auth.PasswordUtil;
import com.shiguang.album.repository.CategoryRepository;
import com.shiguang.album.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;


/**
 * 首次启动塞一个管理员和几个默认类别，省得演示时库是空的。
 */
@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final UserRepository users;
    private final CategoryRepository categories;
    private final String adminEmail;
    private final String adminPassword;

    public DataSeeder(UserRepository users, CategoryRepository categories,
                      @Value("${album.seed.admin-email}") String adminEmail,
                      @Value("${album.seed.admin-password}") String adminPassword) {
        this.users = users;
        this.categories = categories;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
    }

    @Override
    public void run(org.springframework.boot.ApplicationArguments args) {
        if (users.countSearch("") == 0) {
            users.insert(adminEmail, "管理员", PasswordUtil.hash(adminEmail, adminPassword), 1);
            log.info("已创建管理员 {} / {}", adminEmail, adminPassword);
        }
        /* 类别不预置：由用户在页面上自己建，空库启动就是干净的 */
    }
}

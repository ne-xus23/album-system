package com.shiguang.album.repository;

public interface LoginLogRepository {

    void insert(long userId, String ip, String ua);
}

package com.shiguang.album.storage;

/**
 * 文件存储端口。业务层只认这个接口，不认具体路径或厂商。
 * 本地磁盘和 MinIO 各是一个实现，换存储只换实现类。
 */
public interface StoragePort {

    /** 存一份数据，返回 key；key 由调用方生成。 */
    String put(String key, byte[] data, String contentType);

    byte[] get(String key);

    void delete(String key);

    boolean exists(String key);
}

package com.shiguang.album.common;

/**
 * 业务异常。错误码沿用 HTTP 语义：400 参数、401 未登录、403 无权限、404 不存在、409 冲突。
 */
public class BizException extends RuntimeException {

    private final int code;

    public BizException(int code, String message) {
        super(message);
        this.code = code;
    }

    public BizException(String message) {
        this(400, message);
    }

    public int getCode() {
        return code;
    }
}

package com.shiguang.album.web.dto;

import java.util.List;

/** 上传结果：zone 告诉前端这批进了主区还是成员区，页面据此提示「等一作审核」。 */
public record UploadResult(int success, int failed, List<String> okNames, List<Fail> failures,
                           int zone, int review) {

    public record Fail(String name, String reason) {
    }
}

# bilibili

新增 **`bilibili · 网页评论`** 测试源，刷新原主订阅即可使用，也可单独添加 `https://raw.githubusercontent.com/Nshandeshu/yingx-sources/main/bilibili-comments.json`。这是评论阅读入口，播放仍使用原 B 站源。进入“输入 BV 号查看评论”或热门视频详情，点击 App 的“打开配置中心”按钮打开评论网页；源的搜索只接受 BV 号或含 BV 号的视频链接。网页支持全文、赞数、最热／最新、主评论游标分页及楼中楼分页，没有人为设置评论条数上限。网站可能调整排序或限制公开评论。

网页及请求逻辑打包在 `bilibili-comments.js`，由 App 现有 CatPawOpen / Node 环境在设备内运行，无需连接 Mac 或外部转发服务。网页入口仅由当前客户端的 iPhone / iPad 界面支持，Mac / Apple TV 的 App 不提供该按钮。用户已验证独立网页原型；`node verify-bilibili-web.mjs` 已验证 Mac 和 iPhone 模式的源运行器、详情网页地址、主评论前两页和楼中楼第二页，手机内实际打开仍待真机验证。修改网页后运行 `node experiments/bili-comments/build.mjs` 生成单文件及校验值。

刷新主订阅后选择 **`bilibili · 试用`**：

`https://raw.githubusercontent.com/Nshandeshu/yingx-sources/main/tvbox.json`

首页、分类和搜索结果中每个视频只显示一张卡片。进入视频后，在标题下方的资料链接行点击“全部评论 / 最新评论”进入评论目录，继续加载可翻页。这些目录使用 App 的海报网格，未满足文字评论列表的布局要求；网页测试源提供另一种展示。旧目录与评论标签映射保留。

已有 `bilibili · 评论版` 和独立订阅 `bilibili.json` 保留；该条目的 `builtin.bilibili` 编号启用 App 的 B 站专用页面，页面不展示源提供的资料链接。其原生评论请求由 App 管理并附加游客 Cookie，同一视频实测因此只返回 3 条评论、提前结束。源内完整评论请使用主订阅的 **`bilibili · 试用`**，它的评论请求明确发送空 Cookie。主评论翻页跟随服务器返回的游标，不用页码代替游标。

播放结果携带影匣支持的 `danmaku` 字段，指向当前分 P 的 `seg.so` 弹幕接口；DASH 和 MP4 均携带该字段。影匣可按视频时长分段加载弹幕，切换分 P 时 CID 随之改变。用户已确认真机画质和弹幕正常；切集弹幕关联另有本地检查。

参考脚本 beefreely 3.0.2 的 `useReply` 将主评论与楼中楼请求改成 `credentials: "omit"`，并删除楼中楼的 `x-bili-device-req-json` 参数。源使用同样的无 Cookie 方向，不添加设备限制参数。免登录验证中，主评论前两页分别返回 19、20 条不同记录，楼中楼第二页返回 20 条，并验证了源本身的分类、全文与楼中楼返回结构。能读取的是服务器公开返回的评论；精选、删除、审核及关闭评论等限制仍由网站决定。“最新”请求可能被网站改为精选排序。

参考脚本的 `usePlayurl` 保留网页播放器的原始请求字段，设置 `qn=80`、`try_look=1` 并重新计算 WBI 签名。源最初只复制清晰度参数，漏掉了网页原有的四个 `dm_*` 字段，结果只取得 480P。补齐 `dm_img_str`、`dm_cover_img_str`、`dm_img_list`、`dm_img_inter` 后，三个视频均返回 `dash.video.id=80` 的实际 1080P 视频流。使用通用设备描述，无需浏览器 Cookie、随机用户编号、登录账号或额外依赖；仍使用网站分配的游客标识。完整参考脚本在未登录浏览器中也已复现视频元素 `1920×1080`。

实际提供服务器返回的最高普通 1080P，清晰度也受视频原始分辨率、网站接口与网络风控影响。响应中的清晰度菜单或顶层 `quality` 标记不能代替实际视频流分辨率。JS 源返回分离的视频与音频，影匣里的声音、拖动与连续播放仍需真机验证。

运行 `node verify-bilibili-navigation.mjs` 检查视频卡片不重复、详情评论链接、全文与回复链接、服务器游标、榜单分页和分 P 弹幕关联。运行 `node verify-bilibili-focus.mjs` 检查配置、详情入口、免登录评论与楼中楼分页、真实弹幕 protobuf，并要求三个样例返回真实 1080P 视频流，同时探测音视频媒体数据。缺少真实 1080P 时验证失败。

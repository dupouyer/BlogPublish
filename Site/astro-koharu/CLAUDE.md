# BlogPublish 工程补充

先读根目录 [AGENTS.md](../../AGENTS.md) 和 [PUBLISHING.md](../../PUBLISHING.md)。
发布授权、内容和验收范围以根目录规则为准。周刊另查 [WEEKLY.md](../../WEEKLY.md)。

## 修改站点时

- 从本目录执行 pnpm 命令。修改 config/site.yaml 后重新启动开发服务器或重新构建，配置有缓存。
- 保留历史 Hexo 内容的链接和分类兼容性。系列与专题使用显式元数据，见 [KNOWLEDGE.md](../../KNOWLEDGE.md)。
- 静态内容优先使用 Astro。交互组件只传需要的字段，避免把整篇正文序列化进客户端 HTML。
- 页面切换时处理 astro:page-load 和 astro:before-swap。首次加载若 DOM 已就绪，立即初始化，并避免重复注册监听器。
- 客户端专用状态在挂载后读取，核对 SSR 与首次渲染一致。动画尊重减少动态效果的系统设置。
- 新增技术演示时将数学计算与显示逻辑分开，保留可读的静态后备，核对手机布局与实际交互。

## 验证

按 [验证范围](../../PUBLISHING.md#提交前验证) 执行 pnpm verify。
检查不应重写无关文件。报告失败项与未执行项，保留用户已有修改。

# Cloud Mail

基于 Vue 3 和 Cloudflare Workers 的邮箱服务。支持收发邮件、管理邮箱账号，以及生成、轮换和撤销公开收件链接。

本分支以生产版本 `619d3e8d` 的源码为开发起点。提交代码和发布服务分开进行。仓库没有自动部署工作流，也不包含生产凭据。

| 目录 | 用途 |
| --- | --- |
| [mail-vue](mail-vue) | Vue 页面、请求封装和静态资源 |
| [mail-worker](mail-worker) | HTTP 接口、收件处理、定时任务和数据库初始化 |
| [mail-worker/test](mail-worker/test) | 使用本地模拟数据的单元测试 |

## 快速检查

使用 Node.js 24 和 pnpm 10。在项目根目录执行以下命令即可安装依赖、运行测试并在本地编译。

```sh
pnpm --dir mail-vue install --frozen-lockfile
pnpm --dir mail-worker install --frozen-lockfile
pnpm --dir mail-worker test
pnpm --dir mail-vue build
pnpm --dir mail-worker build
```

前端输出到 `mail-worker/dist/`，后端输出到 `mail-worker/build/`。两个目录都由编译器生成，不要在其中手动维护源码。

- [本地开发与测试](docs/本地开发指南.md)
- [数据库和收件索引](docs/数据库说明.md)
- [生产配置、发布检查与基准版本](docs/部署指南.md)（仅离线生成配置，未添加自动发布流程）

保留上游 [Cloud Mail](https://github.com/maillab/cloud-mail) 的 [MIT 许可证](LICENSE)。

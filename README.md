# PinTodo · 常驻桌面待办清单

一个轻量、启动快、适合常驻 Windows 桌面的待办清单。任务、截止日期、清单、标签、重复规则、随手记和完成历史集中在一个小窗口里。

基于 **Tauri 2 + SolidJS + TypeScript + Rust**，本地 JSON 存储，无云端账号依赖。

## 界面预览

### 主清单

按今天、本周、本月和持续任务分组，支持优先级、标签、描述、进度反馈和挂起。

![PinTodo 主清单](docs/screenshot.png)

### 新建事项

点击输入区的「新建事项」打开完整创建对话框，填写标题、清单、优先级、截止日期、重复、标签和描述后一次保存。

![新建事项](docs/screenshots/task-create.png)

### 截止日期月历

月历支持上下翻月、跨月选择、周末日期和具体时间；新建事项和已有事项改期共用同一套日历逻辑。

![截止日期月历](docs/screenshots/task-calendar.png)

### 右键操作

任务右键菜单保留快速完成、收藏、挂起、优先级、重复和删除，同时提供完整的截止日期入口。

![任务右键菜单](docs/screenshots/task-context-menu.png)

### 小窗口适配

窗口缩小后内容仍可滚动，底部操作和新建表单保持可用。

![小窗口新建事项](docs/screenshots/task-small-window.png)

## 功能

### 待办管理

- 正规的「新建事项」对话框，创建前可完整检查字段
- 原输入框保留回车快速添加和多行粘贴
- 自然语言快速录入：`!1` / `!2` / `!3`、`#标签`、`@清单`
- 截止语法：`今天18:00`、`明天`、`周五`、`下周一`、`月底`
- 重复规则：每天、每周、每月
- 清单切换、优先级、收藏打星、任务描述和进度反馈时间轴
- 右键菜单支持完整截止日期月历，可选周末和跨月日期
- 删除前确认，删除后进入回收站，可恢复或彻底删除

### 桌面体验

- 无边框透明卡片，可拖动、缩放和置顶
- 关闭时可收进侧边栏，显示半圆形待办胶囊
- Win+D 显示桌面时自动进入挂起态，胶囊保留在桌面并可唤回
- 托盘菜单和全局热键
- 支持开机自启
- 浅色、深色和跟随系统主题

### 历史与随手记

- 历史日历按日期查看已完成事项
- 完成事项可导出 Markdown、CSV 和 TXT
- 随手记自动保存，选中文字或多行内容可转换为待办
- 过期完成事项从主清单隐藏，历史数据仍保留

### 数据安全

- 任务、设置、回收站和随手记保存在 `%APPDATA%\PinTodo`
- JSON 原子写入，启动自动备份最近任务文件
- 不依赖在线账号，不把任务内容上传到服务器

## 快捷键

| 操作 | 按键 |
|---|---|
| 显示 / 隐藏 | `Ctrl+Alt+Space` |
| 全局快速添加 | `Ctrl+Alt+A` |
| 搜索 | `/` |
| 撤销 | `Ctrl+Z` |
| 收起 / 返回 | `Esc` |
| 完成选中任务 | `Space` / `Enter` |
| 快捷键与语法指南 | `?` |

如果某个全局热键已被其他软件占用，PinTodo 会记录失败并继续启动，不会因为单个热键不可用而闪退。

## 开发与构建

环境要求：

- Windows 10/11
- Node.js 18+
- Rust stable MSVC toolchain
- Visual Studio Build Tools：C++ 工作负载和 Windows SDK
- WebView2 Runtime

```bash
npm install
npm run build
npm run tauri dev
npm test
npm run tauri build -- --no-bundle
```

构建产物：

```text
src-tauri/target/release/todo.exe
```

## 测试

```bash
npm test
node tests/smoke.mjs
node tests/check-weekday-menu.mjs
```

界面自动化应运行在 Windows 私有桌面，避免把窗口弹到用户正在使用的桌面。生产数据不作为测试数据使用。

## 技术栈

| 层 | 技术 |
|---|---|
| 桌面运行时 | Tauri 2 / WebView2 |
| 前端 | SolidJS + TypeScript + Vite |
| 后端 | Rust 2021 |
| 存储 | `%APPDATA%\PinTodo` 下的 JSON 和文本文件 |
| Windows 能力 | 托盘、全局热键、窗口状态、桌面前台监测 |

## 许可

MIT

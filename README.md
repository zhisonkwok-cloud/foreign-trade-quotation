<div align="center">

<img src="docs/logo.png" alt="外贸报价系统 logo" width="96" />

# 外贸报价系统 · Foreign Trade Quotation

**为外贸业务员打造的本地离线桌面报价工具**
从询价到出货，一份数据贯穿 **报价单 → PI → 商业发票 CI → 双语装箱单**，一键导出 **PDF / Word / Excel**。

*An offline desktop app for foreign-trade sales teams: quotations, proforma invoices, commercial invoices and bilingual packing lists, exported to PDF, Word and Excel.*

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Version](https://img.shields.io/badge/version-2.0.0--beta.7-informational.svg)
![Platform](https://img.shields.io/badge/platform-macOS%20(Apple%20Silicon)-lightgrey.svg)
![Offline](https://img.shields.io/badge/data-100%25%20local-success.svg)

</div>

---

## ✨ 为什么做这个 / Why

外贸报价常常散落在多个 Excel 模板里：改一个单价要同步改报价单、PI、发票和装箱单，切换客户语言又要重新排版。
**外贸报价系统**把这些环节放进一个本地应用：客户、产品、公司抬头统一维护，单据之间自动继承数据，导出的文件版式一致、可直接发给客户。

> 所有数据保存在你自己的电脑上，不依赖服务器，也不会上传到任何云端。

## 📸 界面预览 / Screenshots

> 以下截图均来自本仓库内置的 **DEMO 示例数据**，不含任何真实客户或价格信息。

| 工作台 Dashboard | 产品价格库 Product library |
| :---: | :---: |
| ![工作台](docs/screenshots/dashboard.png) | ![产品价格库](docs/screenshots/products.png) |

| 单据预览与导出 Document preview | 公司抬头 Company profile |
| :---: | :---: |
| ![单据预览](docs/screenshots/document-preview.png) | ![公司抬头](docs/screenshots/company-profile.png) |

## 🚀 主要功能 / Features

| 模块 | 说明 |
| --- | --- |
| 🧾 **报价单与 PI** | 预算报价、产品报价、形式发票 PI；支持从报价生成 PI，保留历史快照 |
| 📦 **出货单证中心** | 由已确认的 PI 生成商业发票 CI 与装箱单，按来源行同步实际出货数量 |
| 🈶 **多语言单据** | 英文、西班牙语、法语、阿拉伯语（RTL）单据；装箱单品名与材质支持中英双语 |
| 📤 **多格式导出** | PDF（固定分页）、可编辑 Word、可编辑 Excel，支持 CI + 装箱单合并导出 |
| 🖼️ **产品图片** | 报价行可插入多张产品图片，导出时保持比例 |
| 🏷️ **产品库与客户库** | 产品价格库、客户资料库，支持 CSV 模板批量导入 |
| 🏦 **多公司抬头** | 维护多个公司抬头、Logo 与收款账户，报价时自由切换 |
| 📐 **规则与内部复核** | 可配置的本机报价规则（如大额折扣提醒），需要复核的报价会被标记 |
| 🎨 **外观与单据配色** | 多套界面与单据配色方案、表头样式 |
| 💾 **备份与恢复** | 完整数据包导出 / 导入，本机恢复点 |
| 💱 **汇率参考** | 一键打开 Google Finance USD/CNY 页面，仅供人工参考 |

## 🔒 隐私说明 / Privacy

- 本公开版本 **只包含虚构的 DEMO 示例数据**：示例公司、示例客户、示例价格和示例银行信息（均标注为 DEMO），**不含任何真实客户、联系方式、报价、订单或供应商价格**。
- 应用运行时，你录入的业务数据只保存在本机的应用数据目录中；除你主动打开的汇率参考网页外，应用不会联网传输业务数据。
- 请不要把含有真实客户资料的数据库、备份包或导出文件提交到公开仓库（`.gitignore` 已默认忽略常见的数据与导出文件）。

## 🧰 环境要求 / Requirements

- macOS（Apple Silicon）
- [Node.js](https://nodejs.org/) 20 或更高版本（含 npm）
- [Rust](https://www.rust-lang.org/tools/install) stable（建议 1.88 或更高）
- Xcode Command Line Tools：`xcode-select --install`

## 🛠️ 安装与运行 / Install & Run

```bash
# 1. 获取代码
git clone https://github.com/zhisonkwok-cloud/foreign-trade-quotation.git
cd foreign-trade-quotation

# 2. 安装依赖
npm ci

# 3. 浏览器中预览界面（可选，数据保存在浏览器本地）
npm run dev
# 打开 http://127.0.0.1:5179/

# 4. 以桌面应用方式运行
npm run tauri:dev

# 5. 打包 macOS 应用（生成 .app）
npm run tauri:build
```

打包结果位于 `src-tauri/target/release/bundle/`。

其他命令：

| 命令 | 作用 |
| --- | --- |
| `npm run build` | 类型检查并构建前端 |
| `npm run build:single` | 构建单文件 HTML 版本到 `release/` |
| `npm test` | 运行单据、分页、外观与双语装箱单测试 |

## 🗂️ 项目结构 / Project Structure

```text
.
├── src/
│   ├── App.tsx                 # 应用主入口与数据状态
│   ├── components/             # 界面组件：报价编辑台、产品库、客户、公司抬头、出货单证、备份等
│   ├── data/
│   │   ├── sampleData.ts       # DEMO 示例数据（公司、客户、产品、价格均为虚构）
│   │   └── i18n.ts             # 多语言单据文案
│   ├── utils/                  # 计算、规则、导入、单据模型、PDF / Word / Excel 渲染、本地存储
│   └── assets/                 # DEMO Logo
├── src-tauri/                  # Tauri 桌面外壳（Rust）与本机 SQLite 存储
├── public/fonts/               # 离线字体（SIL Open Font License）
├── fixtures/                   # 测试用 DEMO 数据
├── scripts/                    # 自动化测试
├── docs/screenshots/           # README 截图（DEMO 数据）
├── LICENSE
└── README.md
```

## 🧪 示例数据 / Demo Data

首次启动时，应用会载入一组 DEMO 产品、客户和一个 DEMO 公司抬头，方便快速体验。
正式使用前，请在 **公司抬头** 中填写你自己的公司信息、Logo 和收款账户，并替换或删除示例产品与客户。

## 🗺️ 技术栈 / Tech Stack

React 19 · TypeScript · Vite · Tauri 2 · SQLite · pdfmake · docx · ExcelJS

## 🤝 参与贡献 / Contributing

欢迎提交 Issue 和 Pull Request。提交前请确认：

1. `npm run build` 与 `npm test` 通过；
2. 不包含任何真实客户、价格、账户或其他敏感资料。

## 📄 许可证 / License

本项目基于 [MIT License](LICENSE) 开源。

第三方资源：
- Noto Sans SC、Noto Sans Arabic 字体遵循 SIL Open Font License 1.1，详见 `public/fonts/`。
- PDF 导出使用 pdfmake 内置的 Roboto 字体，许可见 `public/fonts/Roboto-license-notice.txt`。

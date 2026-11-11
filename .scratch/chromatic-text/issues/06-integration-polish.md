# 06: 集成收尾：单次撤销、边界、性能、README 与完整验收

**What to build:** 一次上色或清除只产生一次撤销步骤，多段操作也一样；空文档、文档末尾、中文与 emoji 混排、整篇选区等边界都能正确处理；大文档中操作和输入没有明显卡顿；README 与安装说明完成；spec 中的全部验收项在目标 vault 中通过。

**Blocked by:** 03, 05

**Status:** resolved

- [ ] 单次操作（含跨多段）只产生一次撤销，Ctrl+Z 一次复原。
- [ ] 空文档、文档末尾、中文/emoji 混排、整篇选区、空选区的行为符合 spec。
- [ ] 大文档（约 1 万字以上）中操作与输入无感知卡顿。
- [ ] README 包含功能说明、安装步骤、已知限制。
- [ ] spec 验收清单逐项通过。
- [ ] 构建产物最终部署到 `408专业课` vault。

## Comments

实现完成并合入集成分支 `feat/chromatic-text`（合并提交 `999ad78`），随后代码审查修复并入 `199a64a`。

- 单次撤销：UI 仅 1 处 `editor.replaceRange`、0 处 `transaction`；跨段操作返回单个 replace 范围。
- 边界与性能：新增 `boundary.test.ts`、`performance.test.ts`；30,000 字符文档实测约 4–14ms，并修复双链检测的 O(n²) 热点。
- README（中文）包含功能、安装、使用、开发命令与已知限制。
- 最终验证：5 个测试文件、198 条测试通过；`tsc --noEmit` 与 esbuild 生产构建通过。
- 部署：`main.js`、`manifest.json`、`styles.css` 已复制到 `408专业课/.obsidian/plugins/chromatic-text/`，哈希一致、manifest 可解析。
- 待人工：在 Obsidian 中启用插件并完成 spec「手工验收」清单（Live Preview/阅读视图、主题切换、子菜单与回退、Notice、单次撤销、大文档输入）。

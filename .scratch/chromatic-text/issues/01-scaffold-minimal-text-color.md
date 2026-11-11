# 01: 工程骨架与最小上色路径（文字·红）

**What to build:** 用户可以在 Obsidian 中加载 Chromatic Text 插件，选中一段普通文字后右键点击「文字颜色：红」，文字立即变成红色；Live Preview 和阅读视图都显示颜色，深色模式下显示亮红色；插件构建产物可以安装到目标 vault 中正常使用。核心颜色引擎具备第一个自动化测试，后续 ticket 在此基础上扩展。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 项目具备可构建的 TypeScript + esbuild 工程，产出 Obsidian 插件所需的 manifest、main.js、styles.css，Vitest 可运行。
- [ ] 插件在 Obsidian 1.13.4 中加载无报错，目标 vault 可启用。
- [ ] 编辑器中有选区时右键出现「文字颜色：红」菜单项；无选区时不出现。
- [ ] 应用后写入带预设红色 class 与对应 hex 的标准内联 span，Live Preview 与阅读视图显示红色。
- [ ] 深色模式下该预设色显示为亮红色（主题覆盖生效）。
- [ ] 颜色引擎的第一个单测通过（单行、普通文字、预设红色）。
- [ ] 构建产物复制到 `408专业课` vault 后可手工验收上述行为。

import { themeFor } from "./design.mjs";
export function preferences(data) {
  const {
    prompt,
    theme,
    selectedPalette,
    previous = {},
    adjust = {},
    repair,
  } = data;
  const command = repair
    ? ""
    : prompt.replace(
        /(?:标题改为|标题改成|改名为|命名为|标题为)[^，。,\n]+/g,
        "",
      );
  const choice = themeFor(command, theme, selectedPalette);
  const compact =
    adjust.compact ??
    (/紧凑|密集/.test(command)
      ? true
      : /宽松|舒展/.test(command)
        ? false
        : (previous.compact ?? data.compact));
  const font =
    adjust.font ??
    (/衬线|杂志风/.test(command) && !/无衬线/.test(command)
      ? "editorial"
      : /无衬线|简洁字体/.test(command)
        ? "clean"
        : previous.font);
  const primary =
    adjust.primary ??
    command.match(/#[a-f0-9]{6}\b/i)?.[0] ??
    (choice === theme ? previous.primary : "");
  const search =
    adjust.search ??
    (/(?:隐藏|去掉|移除|关闭|取消|删除).*搜索/.test(command)
      ? false
      : /搜索/.test(command)
        ? true
        : previous.search);
  return {
    theme: choice,
    compact: !!compact,
    font: ["editorial", "clean", "studio"].includes(font) ? font : "auto",
    primary: /^#[a-f0-9]{6}$/i.test(primary) ? primary : "",
    search: !!search,
  };
}

import "@fontsource-variable/noto-sans-sc";
import "@fontsource-variable/inter";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/plus-jakarta-sans";
import "./style.css";
import "./templates/theme.css";
import "./workspace.css";
import "./home.css";
export const metadata = {
  title: "MyAtoms · 应用工坊",
  description: "从想法到交互原型，设计、预览与源码在同一个工作台。",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}

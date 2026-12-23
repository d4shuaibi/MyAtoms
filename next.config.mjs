export default {
  devIndicators: false,
  ...(process.env.MYATOMS_STANDALONE === "1" ? { output: "standalone" } : {}),
  outputFileTracingIncludes: {
    "/*": ["./vendor/uipro/*.csv", "./app/templates/*", "./app/checklist.tsx"],
  },
};

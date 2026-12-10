import tseslint from "typescript-eslint";
export default tseslint.config(
  { ignores: ["dist/**", "artifacts/**", "node_modules/**", "**/node_modules/**"] },
  { files: ["**/*.ts"], extends: [tseslint.configs.recommended] },
);

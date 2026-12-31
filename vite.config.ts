import { defineConfig } from 'vite';

// base を相対にして、どのフォルダに置いても動くようにする
export default defineConfig({ base: './', build: { target: 'es2022' } });

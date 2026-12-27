export type GeneratedArtifact = {
  codeFileName: string;
  testFileName: string;
  code: string;
  tests: string;
};

export type GeneratedFile = {
  path: string;
  content: string;
};

export type TestRunResult = {
  passed: boolean;
  output: string;
};

export interface TargetAdapter {
  readonly id: string;
  readonly label: string;
  readonly systemInstructions: string;
  getFileNames(baseName: string): { codeFileName: string; testFileName: string };
  prepareOutputDir?(baseOutDir: string, moduleOutDir: string): void;
  formatImportHint?(baseOutDir: string, fromCodePath: string, toCodePath: string): string;
  runTests(outputDir: string, testFileName: string, baseOutDir?: string): Promise<TestRunResult>;
}

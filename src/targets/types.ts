export type GeneratedArtifact = {
  codeFileName: string;
  testFileName: string;
  code: string;
  tests: string;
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
  runTests(outputDir: string, testFileName: string): Promise<TestRunResult>;
}

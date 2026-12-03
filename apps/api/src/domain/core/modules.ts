// Future extension point only. Capabilities currently use explicit composition.
export interface Module<Input, Output> {
  readonly id: string;
  execute(input: Input): Promise<Output>;
}
// TODO: Decide module selection and registry lifetime before implementing a registry.

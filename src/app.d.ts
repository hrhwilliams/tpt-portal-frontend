// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  const __API_BASE__: string;

  namespace App {
    /** a Failure, when a request to the service is what failed */
    interface Error {
      message: string;
      status?: number;
      id?: string;
    }
    // interface Locals {}
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};

export const createQueue = (
  rate: number,
  debug: boolean = false,
  name: string = "queue"
): { wait: () => Promise<number>; close: () => void } => {
  let nextInLine = 0;
  let nextTicket = 0;

  const promises = new Map<
    number,
    { resolve: (value: any) => void; reject: () => void }
  >();

  const intervalId = setInterval(() => {
    if (nextInLine >= nextTicket) return;

    // increment the tickets and remove the chosen ticket from the queue
    const ticket = nextInLine++;
    const promise = promises.get(ticket);
    if (promise === undefined) return;
    promises.delete(ticket);

    if (debug && nextInLine % 10 === 0) {
      console.log(`Queue ${name} progress: ${nextInLine}/${nextTicket}`);
    }
    promise.resolve(ticket); // the value parsed in as an argument doesn't matter
  }, rate);

  return {
    async wait() {
      return await new Promise<number>((resolve, reject) => {
        promises.set(nextTicket++, { resolve, reject });
      });
    },
    close() {
      // on close, reject all promises, and cancel the interval
      Object.values(promises).forEach(({ reject }) => {
        reject();
      });
      clearInterval(intervalId);
    },
  };
};

export class QueueDecorator {
  private queue: ReturnType<typeof createQueue>;

  constructor(rate: number, debug: boolean = false, name: string = "queue") {
    this.queue = createQueue(rate, debug, name);
  }

  rateLimit() {
    const queue = this.queue;
    return (_: any, __: string, descriptor: PropertyDescriptor) => {
      const originalMethod = descriptor.value;

      descriptor.value = async function (...args: any[]) {
        await queue.wait();
        return originalMethod.apply(this, args);
      };

      return descriptor;
    };
  }

  close() {
    this.queue.close();
  }
}

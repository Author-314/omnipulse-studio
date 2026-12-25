import { metrics, SpanStatusCode, trace } from "@opentelemetry/api";

const tracer = trace.getTracer("omnipulse-studio");
const latency = metrics
  .getMeter("omnipulse-studio")
  .createHistogram("omnipulse.api.duration", {
    description: "API request duration by route group and status",
    unit: "ms",
  });

export async function observe<T extends Response>(
  method: string,
  operation: string,
  requestId: string,
  work: () => Promise<T>,
): Promise<T> {
  return tracer.startActiveSpan(
    "omnipulse.api",
    {
      attributes: {
        "http.request.method": method,
        "studio.operation": operation,
      },
    },
    async (span) => {
      const started = performance.now();
      let status = 500;
      try {
        const result = await work();
        status = result.status;
        return result;
      } finally {
        const elapsed = Math.round(performance.now() - started);
        const attributes = {
          "http.request.method": method,
          "studio.operation": operation,
          "http.response.status_code": status,
        };
        latency.record(elapsed, attributes);
        span.setAttributes(attributes);
        if (status >= 500) span.setStatus({ code: SpanStatusCode.ERROR });
        if (process.env.NODE_ENV === "production") {
          console.log(
            JSON.stringify({
              event: "api.request",
              requestId,
              method,
              operation,
              status,
              elapsed_ms: elapsed,
              trace_id: span.spanContext().traceId,
            }),
          );
        }
        span.end();
      }
    },
  );
}

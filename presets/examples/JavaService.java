import java.util.Objects;

public final class JavaService {
  public record QuotaRequest(String tenantId, int units) {
    public QuotaRequest {
      Objects.requireNonNull(tenantId, "tenantId must not be null");
      tenantId = tenantId.trim();
      if (tenantId.isEmpty()) {
        throw new IllegalArgumentException("tenantId must not be blank");
      }
      if (units <= 0 || units > 10_000) {
        throw new IllegalArgumentException("units must be between 1 and 10000");
      }
    }
  }

  public sealed interface AllocationResult permits AllocationResult.Approved, AllocationResult.Rejected {
    record Approved(int remaining) implements AllocationResult {}
    record Rejected(String reason) implements AllocationResult {}
  }

  public static AllocationResult allocate(QuotaRequest request, int availableUnits) {
    Objects.requireNonNull(request, "request must not be null");
    if (availableUnits < request.units()) {
      return new AllocationResult.Rejected("Insufficient quota available");
    }
    return new AllocationResult.Approved(availableUnits - request.units());
  }
}

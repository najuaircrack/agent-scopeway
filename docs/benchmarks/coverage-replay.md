# Booking coverage follow-up

The matched study recorded two missed regressions in the Scopeway delivery. Its suite missed the rejection of an allowed booking ending at minute 1440 and the loss of conflict checks against bookings made earlier in the same batch. Both implementations already passed those behavior cases. [Original matched results](room-booking-results.md)

The follow-up exercises both cases through the public booking function. The endpoint check accepts minute 1440, confirms the resulting schedule, and rejects the next 15-minute slot beyond the day. The state check proves that two requests each succeed against the starting schedule, then verifies that submitting them together retains the first booking and rejects the later overlap.

From a source checkout, run the isolated replay.

```sh
node --test --test-name-pattern "booking witnesses" tests/quality-benchmark.test.mjs
```

The witnesses pass the correct reference and fail with assertions on both selected faults. The published deliveries and their original scores remain the record of that model study. This follow-up exercises human-authored checks and does not measure how an agent responds to the refreshed skills. [Test-design skill](../../skills/test-design/SKILL.md) · [Verification workflow](../workflows/verification.md)

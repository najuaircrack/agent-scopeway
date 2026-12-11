#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>
#include <span>

namespace scopeway {

inline std::optional<std::span<const std::uint8_t>> slice_checked(
    std::span<const std::uint8_t> buffer,
    std::size_t offset,
    std::size_t count) noexcept {
  if (offset > buffer.size() || count > buffer.size() - offset) {
    return std::nullopt;
  }
  return buffer.subspan(offset, count);
}

inline std::optional<std::uint16_t> read_u16_be(
    std::span<const std::uint8_t> buffer,
    std::size_t offset) noexcept {
  auto bytes = slice_checked(buffer, offset, 2);
  if (!bytes.has_value()) {
    return std::nullopt;
  }
  return static_cast<std::uint16_t>((static_cast<std::uint16_t>((*bytes)[0]) << 8) | (*bytes)[1]);
}

}  // namespace scopeway

#pragma once

#include <cstddef>
#include <cstdint>

std::uint16_t decode_length(const std::uint8_t* bytes, std::size_t size);

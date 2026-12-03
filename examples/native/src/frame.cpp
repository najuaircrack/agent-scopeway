#include "frame.hpp"

#include <stdexcept>

std::uint16_t decode_length(const std::uint8_t* bytes, std::size_t size) {
    if (bytes == nullptr || size < 2) {
        throw std::invalid_argument("Frame length requires two bytes");
    }
    return static_cast<std::uint16_t>(bytes[0]) |
           static_cast<std::uint16_t>(static_cast<std::uint16_t>(bytes[1]) << 8);
}

#include "frame.hpp"

#include <array>
#include <stdexcept>

int main() {
    const std::array<std::uint8_t, 2> bytes{0xff, 0x01};
    if (decode_length(bytes.data(), bytes.size()) != 511) return 1;
    const std::array<std::uint8_t, 2> zero{0, 0};
    if (decode_length(zero.data(), zero.size()) != 0) return 1;
    try {
        decode_length(bytes.data(), 1);
        return 1;
    } catch (const std::invalid_argument&) {
    }
    try {
        decode_length(nullptr, 2);
        return 1;
    } catch (const std::invalid_argument&) {
    }
    return 0;
}

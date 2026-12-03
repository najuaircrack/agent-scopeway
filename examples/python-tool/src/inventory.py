import argparse


def apply_change(quantity: int, delta: int) -> int:
    if type(quantity) is not int or type(delta) is not int:
        raise TypeError("Quantity and change must be integers")
    if quantity < 0:
        raise ValueError("Existing quantity cannot be negative")
    result = quantity + delta
    if result < 0:
        raise ValueError("Change would consume more stock than is available")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Apply a stock change")
    parser.add_argument("quantity", type=int)
    parser.add_argument("delta", type=int)
    args = parser.parse_args()
    try:
        print(apply_change(args.quantity, args.delta))
    except (TypeError, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()

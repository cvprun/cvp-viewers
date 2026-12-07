"""Rolling mean of a noisy signal."""

from collections import deque
from statistics import mean


def rolling_mean(values, window=5):
    buffer = deque(maxlen=window)
    for value in values:
        buffer.append(value)
        yield mean(buffer)


if __name__ == "__main__":
    signal = [3, 5, 4, 8, 6, 7, 9, 12, 10, 11]
    print([round(v, 2) for v in rolling_mean(signal)])

public class Main {
    public static void main(String[] args) {
        var total = java.util.stream.IntStream.rangeClosed(1, 100).sum();
        System.out.println("Sum: " + total);
    }
}

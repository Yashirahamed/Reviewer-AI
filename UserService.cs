using System;
using System.Threading.Tasks;

namespace BadCodeTest
{
    public class UserService
    {
        // ❌ VIOLATION 1: SOLID Principle (Single Responsibility)
        // This class handles user data, but also handles raw database connections and email sending.
        public void ProcessUserAndSendEmail(User user)
        {
            // ❌ VIOLATION 2: Null-Handling Correctness
            // No null check before accessing 'user.Email'. This will throw a NullReferenceException if user is null.
            string userEmail = user.Email;

            // ❌ VIOLATION 3: Async Patterns (Blocking Call)
            // Using .Result on an async method causes thread blocking and potential deadlocks.
            var dbRecord = FetchUserDataAsync(user.Id).Result; 

            // Send email logic (Simulated)
            Console.WriteLine($"Sending email to {userEmail} regarding {dbRecord}");
        }

        private async Task<string> FetchUserDataAsync(int id)
        {
            await Task.Delay(100); // Simulate network call
            return "UserRecord_" + id;
        }
    }

    public class User
    {
        public int Id { get; set; }
        public string Email { get; set; }
    }
}

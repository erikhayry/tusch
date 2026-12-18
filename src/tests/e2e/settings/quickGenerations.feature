Feature: Quick generations on Settings

  @REQ-449-5
  Scenario Outline: A key OpenAI rejects, or no key, is not shown as a failure
    Given I have no OpenAI key saved
    When I save <key> on Settings
    Then the activity card closes by itself, and "<message>" shows under the key field with no "Try again"

    Examples:
      | key            | message                                                |
      | an invalid key | OpenAI didn't accept this key. Check it and try again. |
      | an empty key   | Enter your OpenAI API key.                             |

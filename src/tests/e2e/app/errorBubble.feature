Feature: Errors in a speech bubble

  @REQ-828-1
  Scenario Outline: A failure comes in Blot's speech bubble, with the same words and buttons
    Given I made a comic from the article "https://example.com/article"
    When I <start> and it fails
    Then the <where> says "<title>" and shows the error
    And it has "Try again" and "Close", and no timer or "Cancel generation"
    And the error is in a speech bubble that starts with "Splat!", beside Blot as a splat

    Examples:
      | start                                 | where         | title                       |
      | create another comic                  | activity card | Couldn't create the comic   |
      | save the key "sk-new-key" on Settings | activity card | Couldn't check the API key  |
      | generate a new image for panel 1      | status bar    | Couldn't generate the image |

  @REQ-828-2
  Scenario: A screen reader hears the error, and neither Blot nor the playful word
    Given I made a comic from the article "https://example.com/article"
    When I create another comic and it fails
    Then a screen reader hears what failed, and neither "Splat!" nor Blot

  @REQ-828-3
  Scenario: Opened details stay inside the bubble on a narrow phone
    When making a comic from a story fails with an upstream error
    And I open "Show details" on a 320 px wide screen
    Then nothing in the bubble spills outside it, and the page doesn't scroll sideways

  @REQ-828-4
  Scenario: The bubble is in Swedish too, and its long text stays inside
    When I create a comic with the app in Swedish and it fails
    Then the bubble starts with "Plask!"
    And nothing in the bubble spills outside it, and the page doesn't scroll sideways

  @REQ-828-5
  Scenario: The bubble is readable in dark mode
    Given I chose "Dark" in the "Appearance" group in Settings
    When I create another comic and it fails
    Then the bubble passes the accessibility check

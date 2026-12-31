Feature: Settings as a dialog

  Settings opens over the screen it was opened from, so a key, a model or the language can be
  changed and the user goes straight back (#793).

  @REQ-793-1
  Scenario: Settings over a comic keeps an image being made
    Given I made a comic from the article "https://example.com/article"
    And panel 1's image is being made
    When I open Settings from the comic's header and close it
    Then I am back on the comic's panel 1, and its image is still being made until it appears

  @REQ-793-2
  Scenario: Back closes Settings
    Given I made a comic from the article "https://example.com/article"
    And I opened Settings from its comic page
    When I go back in the browser
    Then Settings is closed and I see the comic page

  @REQ-793-3
  Scenario: Settings opens again after a reload
    Given I opened Settings from my library
    When I reload the page
    Then the "Settings" dialog opens over my library

  @REQ-1108-1
  Scenario Outline: Closing Settings after a reload puts focus on the way to Settings
    Given I opened Settings from my library
    And I reload the page
    When I close it with <how>
    Then I see my library, with focus on "Settings"

    Examples:
      | how     |
      | "Close" |
      | Escape  |

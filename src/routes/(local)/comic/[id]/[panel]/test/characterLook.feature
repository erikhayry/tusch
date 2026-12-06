Feature: Character look across panel images

  @REQ-412-1
  Scenario: A chosen reference is named and its look wins
    Given I made a comic from the article "https://example.com/article"
    And its first panel has an image
    When I make the second panel's image with a speaker's reference chosen
    Then the AI is told which character that reference shows
    And it is told to take the character's hair and clothes from the reference, not from the description

  @REQ-412-2
  Scenario: A look changed by an instruction is kept for later panels
    Given I made a comic from the article "https://example.com/article"
    When I make the first panel's image with the instruction "Give her red hair and a green coat"
    And I make the second panel's image
    Then the AI gets that character's description with red hair and a green coat

  @REQ-412-3
  Scenario: The changed look is kept after a reload
    Given I made a comic from the article "https://example.com/article"
    And I made the first panel's image with the instruction "Give her red hair and a green coat"
    When I reload the page and make the second panel's image
    Then the AI gets that character's description with red hair and a green coat

  @REQ-412-4
  Scenario: An image made without an instruction leaves the descriptions alone
    Given I made a comic from the article "https://example.com/article"
    When I make the first panel's image without an instruction
    Then every character's description is the same as before

  @REQ-412-5
  Scenario: A failed image leaves the descriptions alone
    Given I made a comic from the article "https://example.com/article"
    When making the first panel's image with the instruction "Give her red hair" fails
    Then every character's description is the same as before

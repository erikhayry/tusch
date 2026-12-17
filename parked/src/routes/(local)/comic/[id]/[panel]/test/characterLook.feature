Feature: Character look across panel images

  @REQ-412-1
  Scenario: A chosen reference is named and its look wins
    Given I made a comic from the article "https://example.com/article"
    And its first panel has an image
    When I make the second panel's image with a speaker's reference chosen
    Then the AI is told which character that reference shows
    And it is told to take the character's hair and clothes from the reference, not from the description

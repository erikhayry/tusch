Feature: Creating a comic

  @REQ-1074-1
  Scenario: A long comic is written in parts, and the footer says which
    When I make a comic with 100 panels from the article "https://example.com/article"
    Then the dialog's footer says "Writing panels 1 to 20 of 100", then each next part, up to "Writing panels 81 to 100 of 100"
    And its workspace lists 100 panels

  @REQ-1074-2
  Scenario: A comic of 20 panels or fewer is written at once
    When I make a comic with 20 panels from the article "https://example.com/article"
    Then the dialog's footer says "Creating comic" until it opens, and never "Writing panels"

  @REQ-1074-3
  Scenario: "Try again" goes on from the part that failed
    Given I start making a comic with 100 panels from the article "https://example.com/article"
    When writing panels 61 to 80 fails
    Then the footer says "Couldn't write panels 61 to 80" with "Try again", and my library has no new comic
    When I choose "Try again"
    Then the footer says "Writing panels 61 to 80 of 100", and the comic opens with 100 panels

  @REQ-1074-4
  Scenario: Cancelling a long comic between parts makes no comic
    When I start making a comic with 100 panels from the article "https://example.com/article" and press "Cancel generation" while panels 41 to 60 are written
    Then the card closes, no comic is made, no error shows and the composer keeps what I typed

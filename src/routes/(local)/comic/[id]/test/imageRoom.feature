Feature: Room for captions and speech

  @REQ-423-1
  Scenario: A panel image leaves room for captions and speech
    Given I made a comic from the article "https://example.com/article"
    When I add an image to its first panel
    Then the image request asks to keep the top-left quarter and the bottom band free of faces, heads and key action, with only background there

  @REQ-423-2
  Scenario: A panel without captions or speech still leaves the room
    Given I made a comic from the article "https://example.com/article"
    And its first panel has no captions or speech
    When I add an image to that panel
    Then the image request still asks to keep the top-left quarter and the bottom band clear

  @REQ-423-3
  Scenario: The cover leaves room for the title
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and it finishes
    Then the cover request asks to keep the top-left corner free of faces, heads and key action, with only background there

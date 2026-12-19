Feature: Reading a kids comic

  The viewer shows a kids comic's cover, then one panel after another, with the child's words
  on the pictures, and ends by counting the words the child wrote (docs/v2/ux-proposal.md,
  "Reading").

  Background:
    Given a grown-up set up the OpenAI key and models in Settings
    And I started a kids comic titled "The Brave Cat" with "Mira" and "Cat"
    And I write "The cat climbs up" as what happens
    And I add speech "Hold on, I'm coming!" for "Cat" and a box of words "Meanwhile in the park"

  @REQ-759-1
  Scenario: The viewer shows the cover, then each panel with its words on the picture
    When I read my kids comic on a wide screen
    Then the viewer shows "The Brave Cat" on the cover, then panel 1 with "Hold on, I'm coming!" and "Meanwhile in the park"

  @REQ-759-2
  Scenario: The end card counts the words the child wrote
    When I read my kids comic on a wide screen
    Then the end card says "The end" and "You wrote 12 words", with no next episode to make

  @REQ-759-3
  Scenario: The downloaded file ends with the same card
    When I read my kids comic on a wide screen
    And I download it and open the saved file
    Then the file ends with "The end" and "You wrote 12 words"
